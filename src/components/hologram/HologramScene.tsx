import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Handedness, JointZoneId, MechanicMode, PoseFrame, PowerTier } from '../../types/domain';
import {
  computeAthleteProportions,
  getZoneAnchorPosition,
  isWebGLAvailable,
  landmarksToHologramPose,
  POWER_TIER_COLORS,
  sampleKineticPathPoints,
  tierToApproxScore,
  type HologramPose,
  type Vec3,
} from './hologramUtils';

export type HologramCameraPreset = 'match' | 'threeQuarter' | 'front' | 'overhead';

interface HologramSceneProps {
  frame?: PoseFrame;
  ghostProFrame?: PoseFrame;
  mode: MechanicMode;
  handedness: Handedness;
  athleteWeightLbs?: number;
  jointTiers?: Record<JointZoneId, PowerTier>;
  zoneScores?: Record<JointZoneId, number>;
  rearLoadPct?: number;
  frontLoadPct?: number;
  cameraPreset?: HologramCameraPreset;
  compact?: boolean;
  /** Optional real video URL + current timestamp to digitalize the actual student behind the 3D hologram */
  videoUrl?: string;
  videoTimeSec?: number;
  videoDigitalizeBlend?: number; // 0..0.75
}

const ANATOMICAL_LIMBS: {
  a: number;
  b: number;
  profile: 'upperArm' | 'forearm' | 'thigh' | 'calf';
}[] = [
  { a: 11, b: 13, profile: 'upperArm' },
  { a: 13, b: 15, profile: 'forearm' },
  { a: 12, b: 14, profile: 'upperArm' },
  { a: 14, b: 16, profile: 'forearm' },
  { a: 23, b: 25, profile: 'thigh' },
  { a: 25, b: 27, profile: 'calf' },
  { a: 24, b: 26, profile: 'thigh' },
  { a: 26, b: 28, profile: 'calf' },
];

/**
 * Custom X-Ray Holographic Fresnel Shader:
 * Deep translucent cobalt core + bright luminous electric-cyan silhouette rim +
 * fine anatomical scanlines and subtle contour grid shimmer (modeled on reference image).
 */
const HOLO_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const HOLO_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uUseThermal;
  uniform vec3 uZonePos[5];
  uniform float uZoneScore[5];
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  vec3 scoreToThermalColor(float s) {
    vec3 cRed = vec3(0.94, 0.19, 0.19);
    vec3 cOrange = vec3(0.98, 0.45, 0.09);
    vec3 cYellow = vec3(0.93, 0.78, 0.07);
    vec3 cGreen = vec3(0.09, 0.84, 0.40);
    if (s < 52.0) {
      return mix(cRed, cOrange, clamp((s - 32.0) / 20.0, 0.0, 1.0));
    } else if (s < 74.0) {
      return mix(cOrange, cYellow, clamp((s - 52.0) / 22.0, 0.0, 1.0));
    }
    return mix(cYellow, cGreen, clamp((s - 74.0) / 18.0, 0.0, 1.0));
  }

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float ndotv = abs(dot(normal, viewDir));
    float fresnel = pow(1.0 - ndotv, 2.2);
    float hotRim = pow(1.0 - ndotv, 4.4);

    // Sculpted 3D anatomical shading so body tone reads clearly
    vec3 keyLight = normalize(vec3(0.45, 0.75, 0.65));
    float diff = 0.42 + 0.58 * max(0.0, dot(normal, keyLight));

    // Fine organic anatomical geodesic contour lines
    float gridU = smoothstep(0.93, 0.995, abs(sin(vUv.x * 3.14159 * 14.0)));
    float gridV = smoothstep(0.93, 0.995, abs(sin(vUv.y * 3.14159 * 18.0)));
    float geoGrid = max(gridU, gridV) * 0.24;

    if (uUseThermal > 0.5) {
      // Smooth continuous Gaussian RBF gradient across the 5 kinetic zones (Green->Yellow->Orange->Red)
      float wSum = 0.001;
      float sSum = 80.0 * 0.001;
      for (int i = 0; i < 5; i++) {
        vec3 d = vWorldPos - uZonePos[i];
        float w = exp(-dot(d, d) / (2.0 * 0.34 * 0.34));
        wSum += w;
        sSum += w * uZoneScore[i];
      }
      float localScore = sSum / wSum;
      vec3 thermalCol = scoreToThermalColor(localScore);

      // Keep head & extreme upper cranium in holographic cyan while body musculature displays thermal gradient
      float bodyMask = smoothstep(1.56, 1.44, vWorldPos.y);
      vec3 baseCol = mix(uCoreColor * 1.4, thermalCol, bodyMask * 0.86) * diff;
      vec3 rimCol = mix(thermalCol, uRimColor, 0.58);
      vec3 col = baseCol + rimCol * (fresnel * 0.72 + hotRim * 0.52) + uRimColor * geoGrid;

      float alpha = clamp((0.76 + fresnel * 0.22) * uOpacity, 0.25, 0.96);
      gl_FragColor = vec4(col, alpha);
    } else {
      float sweepWave = smoothstep(0.93, 1.0, sin(vWorldPos.y * 3.2 - uTime * 1.5));
      vec3 col = mix(uCoreColor, uRimColor, fresnel) * diff;
      col += uRimColor * (hotRim * 0.75 + geoGrid) + vec3(0.55, 0.98, 1.0) * sweepWave * 0.22;
      float alpha = clamp((0.16 + fresnel * 0.74 + geoGrid * 0.28) * uOpacity, 0.06, 0.94);
      gl_FragColor = vec4(col, alpha);
    }
  }
`;

function createHoloSkinMaterial(
  coreHex: string,
  rimHex: string,
  opacity = 0.95,
  useThermal = false
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uUseThermal: { value: useThermal ? 1.0 : 0.0 },
      uZonePos: {
        value: [
          new THREE.Vector3(0, 0.9, 0),
          new THREE.Vector3(0, 1.15, 0),
          new THREE.Vector3(0, 0.5, 0),
          new THREE.Vector3(0, 1.4, 0),
          new THREE.Vector3(0, 1.2, 0),
        ],
      },
      uZoneScore: { value: [85, 85, 85, 85, 85] },
    },
    vertexShader: HOLO_VERTEX,
    fragmentShader: HOLO_FRAGMENT,
    transparent: true,
    depthWrite: useThermal,
    blending: useThermal ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Sculpted human cranium + jawline lathe profile (unit height centered at origin) */
function createSculptedHeadGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.115), // chin point
    new THREE.Vector2(0.042, -0.102), // lower jaw
    new THREE.Vector2(0.068, -0.068), // jawline
    new THREE.Vector2(0.082, -0.02),  // cheeks
    new THREE.Vector2(0.086, 0.03),   // temples
    new THREE.Vector2(0.083, 0.075),  // forehead
    new THREE.Vector2(0.064, 0.108),  // upper cranium
    new THREE.Vector2(0.032, 0.125),
    new THREE.Vector2(0.001, 0.13),   // crown
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(0.92, 1.0, 1.08); // natural front-to-back cranial depth
  return geo;
}

/** Sculpted athletic torso (deltoid/chest flare -> ribcage -> tapered waist -> hips) */
function createSculptedTorsoGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.52),
    new THREE.Vector2(0.11, -0.5),   // base of pelvis
    new THREE.Vector2(0.135, -0.36), // glutes / hips
    new THREE.Vector2(0.118, -0.14), // athletic waist / obliques
    new THREE.Vector2(0.132, 0.06),  // lower ribcage
    new THREE.Vector2(0.158, 0.28),  // lats & chest
    new THREE.Vector2(0.172, 0.42),  // broad shoulder line
    new THREE.Vector2(0.11, 0.49),   // trapezius slope
    new THREE.Vector2(0.052, 0.52),  // neck collar
    new THREE.Vector2(0.001, 0.53),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.scale(1.12, 1.0, 0.72); // realistic human chest width vs front-to-back thickness
  return geo;
}

/** Sculpted muscular limb lathe geometry spanning y = -0.5 to +0.5 */
function createMuscularLimbGeometry(
  profile: 'upperArm' | 'forearm' | 'thigh' | 'calf'
): THREE.LatheGeometry {
  let radii: [number, number][];
  if (profile === 'upperArm') {
    radii = [
      [0.001, -0.5],
      [0.038, -0.46], // elbow end
      [0.046, -0.25],
      [0.056, 0.04],  // bicep/tricep peak
      [0.062, 0.34],  // deltoid cap
      [0.048, 0.48],
      [0.001, 0.5],
    ];
  } else if (profile === 'forearm') {
    radii = [
      [0.001, -0.5],
      [0.026, -0.47], // wrist
      [0.032, -0.2],
      [0.045, 0.18],  // forearm extensor/flexor fullness
      [0.044, 0.44],  // elbow
      [0.001, 0.5],
    ];
  } else if (profile === 'thigh') {
    radii = [
      [0.001, -0.5],
      [0.054, -0.47], // knee
      [0.068, -0.18],
      [0.084, 0.14],  // quad/hamstring sweep
      [0.092, 0.4],   // upper hip/thigh
      [0.072, 0.49],
      [0.001, 0.5],
    ];
  } else {
    radii = [
      [0.001, -0.5],
      [0.034, -0.47], // ankle
      [0.042, -0.18], // achilles taper
      [0.062, 0.16],  // gastrocnemius calf peak
      [0.055, 0.44],  // knee
      [0.001, 0.5],
    ];
  }
  const pts = radii.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 20);
}

function orientBetweenPoints(
  obj: THREE.Object3D,
  from: Vec3,
  to: Vec3,
  thicknessX = 1,
  thicknessZ = 1
) {
  const va = new THREE.Vector3(from.x, from.y, from.z);
  const vb = new THREE.Vector3(to.x, to.y, to.z);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = Math.max(0.02, dir.length());
  obj.position.copy(va).addScaledVector(dir, 0.5);
  obj.scale.set(thicknessX, len, thicknessZ);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

const DEFAULT_TIERS: Record<JointZoneId, PowerTier> = {
  rearHip: 'green',
  pelvisCore: 'yellow',
  frontKnee: 'green',
  shoulders: 'green',
  handsArm: 'yellow',
};

export const HologramScene: React.FC<HologramSceneProps> = ({
  frame,
  ghostProFrame,
  mode,
  handedness,
  athleteWeightLbs = 175,
  jointTiers = DEFAULT_TIERS,
  zoneScores,
  rearLoadPct = 55,
  frontLoadPct = 45,
  cameraPreset = 'threeQuarter',
  compact = false,
  videoUrl,
  videoTimeSec = 0,
  videoDigitalizeBlend = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const [webglOk, setWebglOk] = useState<boolean>(() => isWebGLAvailable());
  const orbitRef = useRef({ yaw: 0.35, pitch: 0.12, dragging: false, lastX: 0, lastY: 0 });

  const hasRealVideoBackdrop = Boolean(
    videoUrl && !videoUrl.startsWith('sample://') && videoDigitalizeBlend > 0.02
  );

  // Sync optional digitalized real-video backdrop frame to exact scrub timestamp
  useEffect(() => {
    const vid = bgVideoRef.current;
    if (!vid || !hasRealVideoBackdrop) return;
    if (Math.abs(vid.currentTime - videoTimeSec) > 0.03) {
      vid.currentTime = videoTimeSec;
    }
  }, [videoTimeSec, hasRealVideoBackdrop, videoUrl]);

  const pose = useMemo(
    () => landmarksToHologramPose(frame, mode, handedness),
    [frame, mode, handedness]
  );
  const proportions = useMemo(
    () => computeAthleteProportions(pose, athleteWeightLbs),
    [pose, athleteWeightLbs]
  );
  const ghostPose = useMemo(
    () => (ghostProFrame ? landmarksToHologramPose(ghostProFrame, mode, handedness) : null),
    [ghostProFrame, mode, handedness]
  );

  useEffect(() => {
    if (cameraPreset === 'match') {
      orbitRef.current.yaw = 0.0;
      orbitRef.current.pitch = 0.04;
    } else if (cameraPreset === 'threeQuarter') {
      orbitRef.current.yaw = 0.42;
      orbitRef.current.pitch = 0.14;
    } else if (cameraPreset === 'front') {
      orbitRef.current.yaw = Math.PI / 2;
      orbitRef.current.pitch = 0.08;
    } else {
      orbitRef.current.yaw = 0.2;
      orbitRef.current.pitch = 1.05;
    }
  }, [cameraPreset]);

  const liveDataRef = useRef({
    pose,
    proportions,
    ghostPose,
    jointTiers,
    zoneScores,
    rearLoadPct,
    frontLoadPct,
    handedness,
    transparentBg: hasRealVideoBackdrop,
  });
  liveDataRef.current = {
    pose,
    proportions,
    ghostPose,
    jointTiers,
    zoneScores,
    rearLoadPct,
    frontLoadPct,
    handedness,
    transparentBg: hasRealVideoBackdrop,
  };

  // Three.js Sculpted Anatomical Hologram + UnrealBloom + Glowing Kinetic Filaments
  useEffect(() => {
    if (!webglOk || !containerRef.current) return;
    const container = containerRef.current;
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 30);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglOk(false);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Optional UnrealBloom volumetric glow post-processing
    let composer: EffectComposer | null = null;
    try {
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.46, 0.5, 0.42);
      composer = new EffectComposer(renderer);
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
    } catch {
      composer = null;
    }

    // Sci-Fi Floor Scanner Grid + Concentric Calibration Rings
    const grid = new THREE.GridHelper(6.5, 28, 0x00e5ff, 0x0b2244);
    grid.position.y = 0;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.24;
    });
    scene.add(grid);

    const floorRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const outerScanRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 0.98, 64), floorRingMat);
    outerScanRing.rotation.x = -Math.PI / 2;
    outerScanRing.position.y = 0.006;
    const innerScanRing = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.56, 48), floorRingMat);
    innerScanRing.rotation.x = -Math.PI / 2;
    innerScanRing.position.y = 0.008;
    scene.add(outerScanRing, innerScanRing);

    // Materials: Sculpted thermal-gradient holographic skin (integrated Green->Yellow->Orange->Red) + subtle scan mesh
    const holoSkinMat = createHoloSkinMaterial('#083372', '#5ef6ff', 0.96, true);
    const holoWireMat = new THREE.MeshBasicMaterial({
      color: 0x38f6ff,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ghostMat = createHoloSkinMaterial('#784c0a', '#fde68a', 0.34, false);

    // Helper: creates a dual-layered sculpted holographic part (glowing skin + subtle scan mesh)
    const makeHoloPart = (geometry: THREE.BufferGeometry): THREE.Group => {
      const grp = new THREE.Group();
      const skin = new THREE.Mesh(geometry, holoSkinMat);
      const wire = new THREE.Mesh(geometry, holoWireMat);
      wire.scale.setScalar(1.012);
      grp.add(skin, wire);
      return grp;
    };

    const studentGroup = new THREE.Group();
    scene.add(studentGroup);

    // Sculpted Anatomical Body Parts
    const headGeo = createSculptedHeadGeometry();
    const neckGeo = new THREE.CylinderGeometry(0.044, 0.056, 1, 16);
    const torsoGeo = createSculptedTorsoGeometry();
    const shoulderCapGeo = new THREE.SphereGeometry(0.068, 18, 16);
    const handGeo = new THREE.SphereGeometry(0.042, 14, 12);
    handGeo.scale(0.85, 1.25, 0.65);
    const cleatGeo = new THREE.BoxGeometry(0.085, 0.055, 0.19);

    const headPart = makeHoloPart(headGeo);
    const neckPart = makeHoloPart(neckGeo);
    const torsoPart = makeHoloPart(torsoGeo);
    const leftDeltoid = makeHoloPart(shoulderCapGeo);
    const rightDeltoid = makeHoloPart(shoulderCapGeo);
    const leftHand = makeHoloPart(handGeo);
    const rightHand = makeHoloPart(handGeo);
    const leftCleat = makeHoloPart(cleatGeo);
    const rightCleat = makeHoloPart(cleatGeo);
    studentGroup.add(
      headPart,
      neckPart,
      torsoPart,
      leftDeltoid,
      rightDeltoid,
      leftHand,
      rightHand,
      leftCleat,
      rightCleat
    );

    const limbGeos = {
      upperArm: createMuscularLimbGeometry('upperArm'),
      forearm: createMuscularLimbGeometry('forearm'),
      thigh: createMuscularLimbGeometry('thigh'),
      calf: createMuscularLimbGeometry('calf'),
    };
    const limbParts = ANATOMICAL_LIMBS.map((l) => {
      const part = makeHoloPart(limbGeos[l.profile]);
      studentGroup.add(part);
      return part;
    });

    // Stylized glowing holographic bat
    const batMat = createHoloSkinMaterial('#0284c7', '#a5f3fc', 0.92);
    const batGeo = new THREE.CylinderGeometry(0.034, 0.015, 1, 18);
    const batMesh = new THREE.Mesh(batGeo, batMat);
    studentGroup.add(batMesh);

    // Internal Fiery/Kinetic Anatomical Energy Network (Spine + Branching Pathways)
    const primaryChainMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const branchChainMat = new THREE.LineBasicMaterial({
      color: 0xff8c52,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });

    // Dynamic segmented spinal core spheres + connecting filament lines (zero per-frame geometry leak!)
    const spineNodeCount = 16;
    const spineNodeGeo = new THREE.SphereGeometry(0.017, 10, 10);
    const spineNodes: THREE.Mesh[] = [];
    for (let i = 0; i < spineNodeCount; i++) {
      const m = new THREE.Mesh(spineNodeGeo, primaryChainMat);
      studentGroup.add(m);
      spineNodes.push(m);
    }

    const spineLineGeo = new THREE.BufferGeometry();
    const spineLine = new THREE.Line(spineLineGeo, branchChainMat);
    studentGroup.add(spineLine);

    const branchLines = [0, 1, 2].map(() => {
      const g = new THREE.BufferGeometry();
      const l = new THREE.Line(g, branchChainMat);
      studentGroup.add(l);
      return { geo: g, line: l };
    });

    // 140 Animated Luminous Energy Particles streaming up the kinetic chain
    const particleCount = 140;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x7df9ff,
      size: 0.028,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const energyParticles = new THREE.Points(particleGeo, particleMat);
    studentGroup.add(energyParticles);

    // 5 kinetic zone IDs fed directly into the 3D body thermal gradient shader (no awkward floating spheres!)
    const zones: JointZoneId[] = ['rearHip', 'pelvisCore', 'frontKnee', 'shoulders', 'handsArm'];

    // Dynamic Ground Weight-Load Force Rings under rear & lead cleats
    const rearRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const frontRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const rearFootRing = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.165, 32), rearRingMat);
    rearFootRing.rotation.x = -Math.PI / 2;
    const frontFootRing = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.165, 32), frontRingMat);
    frontFootRing.rotation.x = -Math.PI / 2;
    scene.add(rearFootRing, frontFootRing);

    // Optional Gold Pro Ghost Overlay
    const ghostGroup = new THREE.Group();
    scene.add(ghostGroup);
    const ghostHead = new THREE.Mesh(headGeo, ghostMat);
    const ghostTorso = new THREE.Mesh(torsoGeo, ghostMat);
    const ghostLimbs = ANATOMICAL_LIMBS.map((l) => {
      const m = new THREE.Mesh(limbGeos[l.profile], ghostMat);
      ghostGroup.add(m);
      return m;
    });
    ghostGroup.add(ghostHead, ghostTorso);

    // Release trajectory arc (Pitching/Catching)
    const arcGeo = new THREE.BufferGeometry();
    const arcMat = new THREE.LineBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const arcLine = new THREE.Line(arcGeo, arcMat);
    studentGroup.add(arcLine);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      holoSkinMat.uniforms.uTime.value = elapsed;
      ghostMat.uniforms.uTime.value = elapsed;
      batMat.uniforms.uTime.value = elapsed;

      const {
        pose: p,
        proportions: prop,
        ghostPose: gp,
        jointTiers: tiers,
        zoneScores: scores,
        rearLoadPct: rPct,
        frontLoadPct: fPct,
        handedness: hand,
        transparentBg,
      } = liveDataRef.current;

      renderer.setClearColor(0x010713, transparentBg ? 0 : 1);

      // Update camera from orbit
      const dist = compact ? 3.25 : 3.05;
      const { yaw, pitch } = orbitRef.current;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        0.95 + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, 0.92, 0);

      // Rotate floor scanner rings gently
      outerScanRing.rotation.z = elapsed * 0.2;
      innerScanRing.rotation.z = -elapsed * 0.35;

      // Sculpted Head, Neck, Torso, Shoulders, Hands & Cleats fitted to athlete proportions
      const head = p.joints[0];
      headPart.position.set(head.x, head.y, head.z);
      headPart.scale.setScalar(prop.headScale);
      orientBetweenPoints(neckPart, p.shoulderMid, { x: head.x, y: head.y - 0.08, z: head.z });

      const torsoScaleX = prop.shoulderRadius / 0.172;
      const torsoScaleZ = prop.hipRadius / 0.135;
      orientBetweenPoints(torsoPart, p.pelvisMid, p.shoulderMid, torsoScaleX, torsoScaleZ);
      // Orient torso chest yaw toward actual shoulder line
      const shYaw = Math.atan2(p.joints[12].z - p.joints[11].z, p.joints[12].x - p.joints[11].x);
      torsoPart.rotateY(-shYaw * 0.45);

      leftDeltoid.position.set(p.joints[11].x, p.joints[11].y, p.joints[11].z);
      rightDeltoid.position.set(p.joints[12].x, p.joints[12].y, p.joints[12].z);
      leftHand.position.set(p.joints[15].x, p.joints[15].y, p.joints[15].z);
      rightHand.position.set(p.joints[16].x, p.joints[16].y, p.joints[16].z);
      leftCleat.position.set(p.joints[27].x, Math.max(0.03, p.joints[27].y - 0.02), p.joints[27].z + 0.03);
      rightCleat.position.set(p.joints[28].x, Math.max(0.03, p.joints[28].y - 0.02), p.joints[28].z + 0.03);

      // Sculpted muscular limbs
      ANATOMICAL_LIMBS.forEach((l, idx) => {
        orientBetweenPoints(
          limbParts[idx],
          p.joints[l.b],
          p.joints[l.a],
          prop.limbThicknessScale,
          prop.limbThicknessScale
        );
      });

      // Holographic Bat or Release Arc
      if (p.batSegment) {
        batMesh.visible = true;
        orientBetweenPoints(batMesh, p.batSegment.handle, p.batSegment.tip);
      } else {
        batMesh.visible = false;
      }

      if (p.releaseArc && p.releaseArc.length >= 2) {
        arcLine.visible = true;
        arcGeo.setFromPoints(p.releaseArc.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z)));
      } else {
        arcLine.visible = false;
      }

      // Internal Anatomical Kinetic Chain (Spine Nodes + Branching Filaments + Streaming Particles)
      const kinetic = sampleKineticPathPoints(p, hand);
      const spineVecs = kinetic.primarySpine.map((v) => new THREE.Vector3(v.x, v.y, v.z));
      const spineCurve = new THREE.CatmullRomCurve3(spineVecs);
      const sampledSpine = spineCurve.getPoints(32);
      spineLineGeo.setFromPoints(sampledSpine);

      for (let i = 0; i < spineNodeCount; i++) {
        const u = i / (spineNodeCount - 1);
        const pt = spineCurve.getPoint(u);
        spineNodes[i].position.copy(pt);
        const nodePulse = 0.75 + 0.45 * Math.sin(elapsed * 6 - u * 8);
        spineNodes[i].scale.setScalar(nodePulse);
      }

      kinetic.secondaryBranches.forEach((branch, idx) => {
        const bVecs = branch.map((v) => new THREE.Vector3(v.x, v.y, v.z));
        const bCurve = new THREE.CatmullRomCurve3(bVecs);
        branchLines[idx].geo.setFromPoints(bCurve.getPoints(16));
      });

      // Stream luminous energy particles along the spine and branches
      const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        const u = ((i / particleCount) + elapsed * 0.42) % 1;
        const pt = spineCurve.getPoint(u);
        const jitterX = Math.sin(elapsed * 4 + i * 1.7) * 0.045;
        const jitterZ = Math.cos(elapsed * 3.5 + i * 2.1) * 0.045;
        posAttr.setXYZ(i, pt.x + jitterX, pt.y, pt.z + jitterZ);
      }
      posAttr.needsUpdate = true;

      // Color internal spine network dynamically by worst active power tier (matches reference glow!)
      const tierRank: Record<PowerTier, number> = { red: 3, orange: 2, yellow: 1, green: 0 };
      const worstTier = zones.reduce<PowerTier>(
        (worst, z) => (tierRank[tiers[z]] > tierRank[worst] ? tiers[z] : worst),
        'green'
      );
      const chainHex =
        worstTier === 'green'
          ? '#34d399'
          : worstTier === 'yellow'
            ? '#fbbf24'
            : worstTier === 'orange'
              ? '#fb923c'
              : '#ff4d4d';
      primaryChainMat.color.set(chainHex);
      branchChainMat.color.set(chainHex);
      particleMat.color.set(worstTier === 'green' ? '#67f3ff' : chainHex);

      // Feed the 5 live kinetic zone 3D anchors & scores directly into the body shader
      // so Green -> Yellow -> Orange -> Red integrates seamlessly right across the athlete's 3D body
      const zonePosArr = holoSkinMat.uniforms.uZonePos.value as THREE.Vector3[];
      const zoneScoreArr = holoSkinMat.uniforms.uZoneScore.value as number[];
      zones.forEach((z, idx) => {
        const anchor = getZoneAnchorPosition(p, z, hand);
        zonePosArr[idx].set(anchor.x, anchor.y, anchor.z);
        const tierScore = tierToApproxScore(tiers[z]);
        zoneScoreArr[idx] =
          scores && Number.isFinite(scores[z]) ? scores[z] * 0.72 + tierScore * 0.28 : tierScore;
      });

      // Ground weight-load rings
      const isR = hand === 'R';
      const rearAnkle = p.joints[isR ? 28 : 27];
      const leadAnkle = p.joints[isR ? 27 : 28];
      rearFootRing.position.set(rearAnkle.x, 0.015, rearAnkle.z);
      rearFootRing.scale.setScalar(0.55 + (rPct / 100) * 1.25);
      frontFootRing.position.set(leadAnkle.x, 0.015, leadAnkle.z);
      frontFootRing.scale.setScalar(0.55 + (fPct / 100) * 1.25);

      // Gold Pro Ghost overlay
      if (gp) {
        ghostGroup.visible = true;
        ghostHead.position.set(gp.joints[0].x, gp.joints[0].y, gp.joints[0].z);
        orientBetweenPoints(ghostTorso, gp.pelvisMid, gp.shoulderMid, torsoScaleX, torsoScaleZ);
        ANATOMICAL_LIMBS.forEach((l, idx) => {
          orientBetweenPoints(ghostLimbs[idx], gp.joints[l.b], gp.joints[l.a], 0.9, 0.9);
        });
      } else {
        ghostGroup.visible = false;
      }

      if (composer && !transparentBg) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = Math.max(260, containerRef.current.clientWidth);
      const h = Math.max(220, containerRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [webglOk, compact]);

  // Graceful Canvas2D Futuristic Holographic Fallback (for non-WebGL / jsdom)
  useEffect(() => {
    if (webglOk || !canvas2dRef.current) return;
    const canvas = canvas2dRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.55);
    grad.addColorStop(0, '#0a224d');
    grad.addColorStop(1, '#050914');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const toScreen = (v: Vec3) => ({
      x: w / 2 + v.x * 165,
      y: h * 0.88 - v.y * 165,
    });

    const drawPose = (p: HologramPose, stroke: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = stroke;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      for (const limb of ANATOMICAL_LIMBS) {
        const a = toScreen(p.joints[limb.a]);
        const b = toScreen(p.joints[limb.b]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      const sh = toScreen(p.shoulderMid);
      const pv = toScreen(p.pelvisMid);
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(pv.x, pv.y);
      ctx.stroke();

      const hd = toScreen(p.joints[0]);
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(hd.x, hd.y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    if (ghostPose) drawPose(ghostPose, '#FDE68A', 0.35);
    drawPose(pose, '#58F2FF', 0.92);

    const kinetic = sampleKineticPathPoints(pose, handedness);
    ctx.save();
    ctx.strokeStyle = '#FB923C';
    ctx.shadowColor = '#FB923C';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;
    ctx.beginPath();
    kinetic.primarySpine.map(toScreen).forEach((pt, idx) =>
      idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
    );
    ctx.stroke();
    ctx.restore();

    const zones: JointZoneId[] = ['rearHip', 'pelvisCore', 'frontKnee', 'shoulders', 'handsArm'];
    for (const z of zones) {
      const pt = toScreen(getZoneAnchorPosition(pose, z, handedness));
      const color = POWER_TIER_COLORS[jointTiers[z]].hex;
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, [webglOk, pose, ghostPose, jointTiers, handedness]);

  const handlePointerDown = (e: React.PointerEvent) => {
    orbitRef.current.dragging = true;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!orbitRef.current.dragging) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    orbitRef.current.yaw += dx * 0.009;
    orbitRef.current.pitch = Math.max(-0.15, Math.min(1.2, orbitRef.current.pitch + dy * 0.007));
  };

  const handlePointerUp = () => {
    orbitRef.current.dragging = false;
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className="relative w-full h-full min-h-[380px] cursor-grab active:cursor-grabbing overflow-hidden bg-[#040812]"
    >
      {/* Atmospheric Volumetric Cyan Backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(0, 229, 255, 0.22) 0%, rgba(12, 34, 78, 0.42) 34%, rgba(4, 8, 18, 0.98) 76%)',
        }}
      />

      {/* Real-Video Athlete Digitalization Layer (turns actual recorded video into glowing cyan X-ray silhouette!) */}
      {hasRealVideoBackdrop && videoUrl && (
        <video
          ref={bgVideoRef}
          src={videoUrl}
          crossOrigin="anonymous"
          muted
          playsInline
          style={{
            opacity: videoDigitalizeBlend,
            filter:
              'grayscale(100%) contrast(160%) brightness(82%) sepia(100%) hue-rotate(162deg) saturate(420%)',
          }}
          className="pointer-events-none absolute inset-0 w-full h-full object-contain mix-blend-screen z-[5]"
        />
      )}

      {/* Subtle Sci-Fi Scanline Overlay */}
      <div
        className="pointer-events-none absolute inset-0 z-[15] opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0, 229, 255, 0.14) 0px, rgba(0, 229, 255, 0.14) 1px, transparent 1px, transparent 4px)',
        }}
      />

      {/* Corner Targeting Reticles */}
      <div className="pointer-events-none absolute inset-3 z-[16]">
        <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-cyan-400/50" />
        <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-cyan-400/50" />
        <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-cyan-400/50" />
        <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-cyan-400/50" />
      </div>

      {webglOk ? (
        <div ref={containerRef} className="relative z-10 w-full h-full" />
      ) : (
        <canvas ref={canvas2dRef} width={640} height={420} className="relative z-10 w-full h-full object-contain" />
      )}
    </div>
  );
};
