import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { MuscleGroupId, PowerTier } from '../../types/domain';
import { isWebGLAvailable, POWER_TIER_COLORS } from '../hologram/hologramUtils';

export type BodyCompCameraView = 'front' | 'back' | 'threeQuarter';

interface BodyCompHologram3DProps {
  heightLabel: string;
  weightLbs: number;
  bmi: number;
  muscleTiers: Record<MuscleGroupId, PowerTier>;
  selectedMuscleId: MuscleGroupId;
  cameraView: BodyCompCameraView;
  onSelectMuscle: (id: MuscleGroupId) => void;
}

const BODY_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPos.xyz;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

/**
 * Cinema-grade Holographic Anatomical Body Shader:
 * Deep translucent sapphire core + radiant cyan-white Fresnel rim + crisp organic
 * geodesic wireframe contour grid + subtle vertical scan wave.
 */
const BODY_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPosition);
    float ndotv = abs(dot(n, v));
    float fresnel = pow(1.0 - ndotv, 2.0);
    float crispRim = pow(1.0 - ndotv, 4.5);

    // Fine anatomical geodesic mesh lines wrapping the 3D body
    float latLine = smoothstep(0.92, 0.995, abs(sin(vUv.y * 3.14159 * 22.0)));
    float lonLine = smoothstep(0.92, 0.995, abs(sin(vUv.x * 3.14159 * 16.0)));
    float grid = max(latLine, lonLine) * 0.44;

    // Gentle upward bio-scanner pulse
    float scan = smoothstep(0.94, 1.0, sin(vWorldPos.y * 3.4 - uTime * 1.4));

    vec3 col = mix(uCoreColor, uRimColor, fresnel);
    col += uRimColor * (crispRim * 0.85 + grid * 0.9) + vec3(0.7, 0.99, 1.0) * scan * 0.35;

    float alpha = clamp(0.14 + fresnel * 0.78 + grid * 0.32 + scan * 0.16, 0.08, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

const MUSCLE_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uSelected;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPosition);
    float ndotv = abs(dot(n, v));
    float fresnel = pow(1.0 - ndotv, 1.55);
    float pulse = 0.85 + 0.15 * sin(uTime * 4.5);
    float fiber = 0.88 + 0.12 * sin(vUv.y * 55.0 + vUv.x * 16.0);
    vec3 col = uColor * (0.72 + fresnel * 1.05 + uSelected * 0.55) * fiber * pulse;
    float alpha = clamp((0.36 + fresnel * 0.44 + uSelected * 0.24) * pulse, 0.25, 0.95);
    gl_FragColor = vec4(col, alpha);
  }
`;

function createSculptedBodyTorso(): THREE.BufferGeometry {
  // High-res anatomical torso + pelvis spanning y = -0.34 (pelvis base) to y = +0.34 (neck collar)
  const profile: [number, number][] = [
    [0.001, -0.35],
    [0.12, -0.33],   // pelvic floor
    [0.158, -0.25],  // hips / glutes
    [0.148, -0.17],  // iliac crest
    [0.132, -0.07],  // tapered athletic waist
    [0.146, 0.04],   // lower ribcage / lats
    [0.172, 0.16],   // mid-chest / lats flare
    [0.192, 0.25],   // broad upper chest & shoulders
    [0.128, 0.31],   // trapezius slope
    [0.062, 0.34],   // neck base
    [0.001, 0.35],
  ];
  const geo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    44
  );

  // Organic anatomical vertex sculpting (chest depth, back spinal groove, glute fullness)
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    // Flatten front-to-back depth naturally
    z *= 0.66;
    x *= 1.06;

    // Pectoral fullness on front (+z) at upper chest (y 0.08..0.24)
    if (z > 0 && y > 0.06 && y < 0.26) {
      const chestBell = Math.sin(((y - 0.06) / 0.2) * Math.PI);
      const pecSplit = Math.sin(Math.min(1, Math.abs(x) / 0.14) * Math.PI);
      z += chestBell * pecSplit * 0.028;
    }
    // Subtle spinal valley groove down center of back (-z)
    if (z < 0 && y > -0.22 && y < 0.26) {
      const centerProximity = Math.exp(-Math.pow(x / 0.042, 2));
      z += centerProximity * 0.018;
    }
    // Sculpted glute contour at lower back (-z, y -0.30..-0.14)
    if (z < 0 && y > -0.32 && y < -0.13) {
      const gluteBell = Math.sin(((y + 0.32) / 0.19) * Math.PI);
      const cheekSplit = Math.sin(Math.min(1, Math.abs(x) / 0.13) * Math.PI);
      z -= gluteBell * cheekSplit * 0.036;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHead(): THREE.LatheGeometry {
  const pts = [
    [0.001, -0.115],
    [0.038, -0.104], // chin
    [0.066, -0.065], // jaw
    [0.08, -0.015],  // cheeks
    [0.085, 0.032],  // temples
    [0.082, 0.078],  // forehead
    [0.062, 0.11],   // upper skull
    [0.028, 0.126],
    [0.001, 0.132],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.scale(0.92, 1.0, 1.06);
  return geo;
}

function createSculptedLimb(kind: 'upperArm' | 'forearm' | 'thigh' | 'calf'): THREE.LatheGeometry {
  let pts: [number, number][];
  if (kind === 'upperArm') {
    pts = [
      [0.001, -0.16],
      [0.042, -0.145],
      [0.052, -0.05],
      [0.062, 0.03],
      [0.068, 0.11],
      [0.052, 0.155],
      [0.001, 0.16],
    ];
  } else if (kind === 'forearm') {
    pts = [
      [0.001, -0.15],
      [0.028, -0.14],
      [0.036, -0.04],
      [0.049, 0.06],
      [0.047, 0.135],
      [0.001, 0.15],
    ];
  } else if (kind === 'thigh') {
    pts = [
      [0.001, -0.23],
      [0.056, -0.215],
      [0.074, -0.08],
      [0.092, 0.06],
      [0.098, 0.175],
      [0.075, 0.225],
      [0.001, 0.23],
    ];
  } else {
    pts = [
      [0.001, -0.22],
      [0.036, -0.205],
      [0.044, -0.08],
      [0.068, 0.07],
      [0.058, 0.195],
      [0.001, 0.22],
    ];
  }
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    24
  );
}

/**
 * Interactive Cinema-Grade 3D WebGL Holographic Human for Body Composition:
 * Features sculpted athletic anatomy scaled to the player's height & weight,
 * glowing cyan Fresnel + geodesic wireframe shell with UnrealBloom, internal
 * spinal/nerve filaments, and clickable Green/Yellow/Orange/Red 3D muscle groups.
 */
export const BodyCompHologram3D: React.FC<BodyCompHologram3DProps> = ({
  heightLabel,
  weightLbs,
  bmi,
  muscleTiers,
  selectedMuscleId,
  cameraView,
  onSelectMuscle,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglOk, setWebglOk] = useState<boolean>(() => isWebGLAvailable());

  const orbitRef = useRef({
    yaw: 0,
    targetYaw: 0,
    pitch: 0.06,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });

  // Smoothly rotate 3D camera toward Front / Back / 3/4 when user switches view or clicks a muscle
  useEffect(() => {
    if (cameraView === 'front') orbitRef.current.targetYaw = 0;
    else if (cameraView === 'back') orbitRef.current.targetYaw = Math.PI;
    else orbitRef.current.targetYaw = 0.55;
  }, [cameraView]);

  const liveRef = useRef({
    muscleTiers,
    selectedMuscleId,
    weightLbs,
    bmi,
    onSelectMuscle,
  });
  liveRef.current = { muscleTiers, selectedMuscleId, weightLbs, bmi, onSelectMuscle };

  useEffect(() => {
    if (!webglOk || !containerRef.current) return;
    const container = containerRef.current;
    const width = Math.max(280, container.clientWidth);
    const height = Math.max(420, container.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 25);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglOk(false);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x010713, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    let composer: EffectComposer | null = null;
    try {
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 1.0, 0.62, 0.14);
      composer = new EffectComposer(renderer);
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
    } catch {
      composer = null;
    }

    // Sci-Fi Floor Calibration Rings & Perspective Scanner Disc
    const floorMat1 = new THREE.MeshBasicMaterial({
      color: 0x38f6ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const floorMat2 = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.65, 64), floorMat1);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.01;
    const midRing = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.4, 48), floorMat2);
    midRing.rotation.x = -Math.PI / 2;
    midRing.position.y = 0.012;
    const innerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.28, 36), floorMat2);
    innerDisc.rotation.x = -Math.PI / 2;
    innerDisc.position.y = 0.008;
    scene.add(outerRing, midRing, innerDisc);

    // Subtle vertical energy columns flanking figure
    const grid = new THREE.GridHelper(5, 24, 0x00d9ff, 0x061b38);
    grid.position.y = 0;
    const gMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.22;
    });
    scene.add(grid);

    // Holographic Anatomical Human Root (scaled subtly by athlete weight/BMI build)
    const humanRoot = new THREE.Group();
    scene.add(humanRoot);

    const bodyMat = new THREE.ShaderMaterial({
      uniforms: {
        uCoreColor: { value: new THREE.Color('#042158') },
        uRimColor: { value: new THREE.Color('#66f9ff') },
        uTime: { value: 0 },
      },
      vertexShader: BODY_VERTEX,
      fragmentShader: BODY_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38f6ff,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const addHoloShell = (geo: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) => {
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(geo, bodyMat);
      const wire = new THREE.Mesh(geo, wireMat);
      wire.scale.setScalar(1.008);
      grp.add(mesh, wire);
      grp.position.set(...pos);
      grp.rotation.set(...rot);
      grp.scale.set(...scale);
      humanRoot.add(grp);
      return grp;
    };

    // Sculpted Full-Body Human Figure (Total height ~ 1.78m)
    const headGeo = createSculptedHead();
    const neckGeo = new THREE.CylinderGeometry(0.048, 0.06, 0.11, 20);
    const torsoGeo = createSculptedBodyTorso();
    const upperArmGeo = createSculptedLimb('upperArm');
    const forearmGeo = createSculptedLimb('forearm');
    const thighGeo = createSculptedLimb('thigh');
    const calfGeo = createSculptedLimb('calf');
    const palmGeo = new THREE.SphereGeometry(0.042, 16, 14);
    palmGeo.scale(0.85, 1.35, 0.48);
    const fingerGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.065, 8);
    const footGeo = new THREE.BoxGeometry(0.082, 0.048, 0.2);

    addHoloShell(headGeo, [0, 1.66, 0]);
    addHoloShell(neckGeo, [0, 1.5, 0]);
    addHoloShell(torsoGeo, [0, 1.15, 0]);

    // Arms (slightly angled heroically outward like reference image)
    for (const side of [-1, 1]) {
      addHoloShell(upperArmGeo, [side * 0.255, 1.255, -0.005], [0, 0, side * 0.22]);
      addHoloShell(forearmGeo, [side * 0.315, 0.995, 0.015], [0.06, 0, side * 0.16]);
      addHoloShell(palmGeo, [side * 0.348, 0.815, 0.025], [0, 0, side * 0.12]);
      // Spread anatomical fingers for realism
      for (let f = -2; f <= 2; f++) {
        addHoloShell(
          fingerGeo,
          [side * (0.352 + f * 0.011), 0.755 - Math.abs(f) * 0.006, 0.028 + f * 0.004],
          [0, 0, side * (0.1 + f * 0.07)]
        );
      }
    }

    // Legs & Feet
    for (const side of [-1, 1]) {
      addHoloShell(thighGeo, [side * 0.105, 0.67, 0], [0, 0, -side * 0.035]);
      addHoloShell(calfGeo, [side * 0.118, 0.26, -0.01], [0, 0, -side * 0.015]);
      addHoloShell(footGeo, [side * 0.122, 0.032, 0.045]);
    }

    // Smooth anatomical joint bridges (deltoid caps, elbows, knees, ankles) for seamless silhouette
    const jointGeo = new THREE.SphereGeometry(1, 18, 16);
    for (const side of [-1, 1]) {
      addHoloShell(jointGeo, [side * 0.215, 1.385, -0.005], [0, 0, 0], [0.072, 0.078, 0.068]);
      addHoloShell(jointGeo, [side * 0.292, 1.12, 0.005], [0, 0, 0], [0.044, 0.046, 0.044]);
      addHoloShell(jointGeo, [side * 0.112, 0.46, 0.004], [0, 0, 0], [0.058, 0.062, 0.058]);
      addHoloShell(jointGeo, [side * 0.12, 0.068, 0], [0, 0, 0], [0.04, 0.042, 0.044]);
    }

    // Internal Luminous Spinal Column + Branching Vascular/Nervous Energy Tree
    const nerveMat = new THREE.LineBasicMaterial({
      color: 0x7bfaff,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const vertebraMat = new THREE.MeshBasicMaterial({
      color: 0xb8fcff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const vertGeo = new THREE.SphereGeometry(0.014, 10, 10);
    for (let i = 0; i < 18; i++) {
      const y = 0.86 + (i / 17) * 0.64;
      const v = new THREE.Mesh(vertGeo, vertebraMat);
      v.position.set(0, y, -0.032 + Math.sin((i / 17) * Math.PI) * 0.012);
      humanRoot.add(v);
    }

    const nervePaths: [number, number, number][][] = [
      [[0, 1.54, -0.025], [0, 1.25, -0.02], [0, 0.86, -0.028]],
      [[0, 1.4, -0.02], [-0.14, 1.38, -0.01], [-0.25, 1.25, 0], [-0.31, 0.99, 0.015], [-0.35, 0.82, 0.025]],
      [[0, 1.4, -0.02], [0.14, 1.38, -0.01], [0.25, 1.25, 0], [0.31, 0.99, 0.015], [0.35, 0.82, 0.025]],
      [[0, 0.88, -0.02], [-0.1, 0.78, 0], [-0.105, 0.52, 0], [-0.118, 0.25, -0.01], [-0.12, 0.05, 0.01]],
      [[0, 0.88, -0.02], [0.1, 0.78, 0], [0.105, 0.52, 0], [0.118, 0.25, -0.01], [0.12, 0.05, 0.01]],
    ];
    for (const pts of nervePaths) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
      humanRoot.add(new THREE.Line(geo, nerveMat));
    }

    // 8 Interactive Sculpted 3D Anatomical Muscle Groups (Green / Yellow / Orange / Red)
    const muscleIds: MuscleGroupId[] = [
      'shoulders',
      'chest',
      'upperBack',
      'coreObliques',
      'forearmsGrip',
      'quads',
      'glutesHamstrings',
      'calves',
    ];
    const muscleMaterials: Record<MuscleGroupId, THREE.ShaderMaterial> = {} as Record<
      MuscleGroupId,
      THREE.ShaderMaterial
    >;
    const clickableMeshes: THREE.Mesh[] = [];

    for (const id of muscleIds) {
      muscleMaterials[id] = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#22c55e') },
          uSelected: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: BODY_VERTEX,
        fragmentShader: MUSCLE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
    }

    const addMusclePart = (
      id: MuscleGroupId,
      geo: THREE.BufferGeometry,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
      scale: [number, number, number] = [1, 1, 1]
    ) => {
      const mesh = new THREE.Mesh(geo, muscleMaterials[id]);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.scale.set(...scale);
      mesh.userData.muscleId = id;
      humanRoot.add(mesh);
      clickableMeshes.push(mesh);
    };

    const sph = new THREE.SphereGeometry(1, 20, 16);
    const cap = new THREE.CapsuleGeometry(0.04, 0.14, 10, 16);

    // 1. Shoulders (Deltoids L/R)
    for (const s of [-1, 1]) {
      addMusclePart('shoulders', sph, [s * 0.22, 1.385, 0], [0, 0, s * 0.28], [0.068, 0.082, 0.068]);
    }
    // 2. Chest (Pectorals L/R - front)
    for (const s of [-1, 1]) {
      addMusclePart('chest', sph, [s * 0.088, 1.32, 0.086], [0, s * 0.22, 0], [0.082, 0.068, 0.042]);
    }
    // 3. Upper Back & Lats (Traps + Lats L/R - back)
    addMusclePart('upperBack', sph, [0, 1.39, -0.072], [0, 0, 0], [0.135, 0.088, 0.042]);
    for (const s of [-1, 1]) {
      addMusclePart('upperBack', sph, [s * 0.105, 1.24, -0.078], [0, 0, -s * 0.24], [0.072, 0.115, 0.04]);
    }
    // 4. Core & Obliques (Abs + Obliques - front/sides)
    addMusclePart('coreObliques', sph, [0, 1.11, 0.078], [0, 0, 0], [0.095, 0.138, 0.045]);
    for (const s of [-1, 1]) {
      addMusclePart('coreObliques', sph, [s * 0.118, 1.09, 0.025], [0, 0, s * 0.08], [0.042, 0.115, 0.062]);
    }
    // 5. Forearms & Grip (L/R)
    for (const s of [-1, 1]) {
      addMusclePart('forearmsGrip', cap, [s * 0.318, 0.995, 0.015], [0.06, 0, s * 0.16], [1.1, 1.15, 1.05]);
    }
    // 6. Quads (L/R - front thighs)
    for (const s of [-1, 1]) {
      addMusclePart('quads', sph, [s * 0.105, 0.69, 0.045], [0, 0, -s * 0.04], [0.074, 0.175, 0.058]);
    }
    // 7. Glutes & Hamstrings (L/R - back)
    for (const s of [-1, 1]) {
      addMusclePart('glutesHamstrings', sph, [s * 0.082, 0.9, -0.076], [0, 0, 0], [0.082, 0.088, 0.064]);
      addMusclePart('glutesHamstrings', sph, [s * 0.106, 0.66, -0.048], [0, 0, -s * 0.04], [0.068, 0.165, 0.052]);
    }
    // 8. Calves (Gastrocnemius L/R)
    for (const s of [-1, 1]) {
      addMusclePart('calves', sph, [s * 0.118, 0.32, -0.032], [0, 0, -s * 0.02], [0.056, 0.125, 0.052]);
    }

    // Pointer drag-to-orbit + click raycasting to select 3D muscles directly
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.moved = false;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      if (Math.hypot(dx, dy) > 4) orbitRef.current.moved = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.targetYaw -= dx * 0.011;
      orbitRef.current.yaw = orbitRef.current.targetYaw;
      orbitRef.current.pitch = Math.max(-0.2, Math.min(0.65, orbitRef.current.pitch + dy * 0.006));
    };
    const onPointerUp = (e: PointerEvent) => {
      const wasClick = orbitRef.current.dragging && !orbitRef.current.moved;
      orbitRef.current.dragging = false;
      if (!wasClick) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      const hitId = hits[0]?.object?.userData?.muscleId as MuscleGroupId | undefined;
      if (hitId) {
        liveRef.current.onSelectMuscle(hitId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      const { muscleTiers: tiers, selectedMuscleId: selId, bmi: curBmi } = liveRef.current;

      // Subtle dynamic body-build scaling based on player's BMI (athletic frame proportionality)
      const widthScale = Math.max(0.88, Math.min(1.18, 0.72 + (curBmi / 24) * 0.28));
      humanRoot.scale.set(widthScale, 1, widthScale);
      // Gentle living-hologram float/breathe
      humanRoot.position.y = Math.sin(elapsed * 1.6) * 0.012;

      bodyMat.uniforms.uTime.value = elapsed;
      for (const id of muscleIds) {
        const tier = tiers[id] ?? 'yellow';
        const mat = muscleMaterials[id];
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uColor.value.set(POWER_TIER_COLORS[tier].hex);
        mat.uniforms.uSelected.value = selId === id ? 1.0 : 0.0;
      }

      // Smoothly interpolate yaw toward target preset
      const diff = orbitRef.current.targetYaw - orbitRef.current.yaw;
      orbitRef.current.yaw += diff * 0.09;

      const dist = 3.15;
      const { yaw, pitch } = orbitRef.current;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        0.96 + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, 0.92, 0);

      outerRing.rotation.z = elapsed * 0.25;
      midRing.rotation.z = -elapsed * 0.4;

      if (composer) composer.render();
      else renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = Math.max(260, containerRef.current.clientWidth);
      const h = Math.max(380, containerRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else if (m) m.dispose();
      });
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [webglOk]);

  if (!webglOk) {
    // Graceful non-WebGL fallback for headless tests
    return (
      <div className="w-full h-[500px] flex flex-col items-center justify-center bg-[#010713] text-cyan-200 font-mono text-xs gap-2 rounded-xl border border-cyan-500/30">
        <span>3D HOLOGRAPHIC BODY MAP ({heightLabel} · {weightLbs} lbs)</span>
        <span className="text-slate-400">Select a muscle group on the right to inspect lift benchmarks.</span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[520px] rounded-xl overflow-hidden bg-[#010713] cursor-grab active:cursor-grabbing select-none">
      {/* Subtle vertical height ruler overlay on left edge */}
      <div className="pointer-events-none absolute left-3 top-14 bottom-12 z-20 flex flex-col justify-between items-start text-[9px] font-mono text-cyan-300/75">
        <span className="border-t border-cyan-400/50 pt-0.5">TOP · {heightLabel}</span>
        <span className="border-t border-cyan-400/30 pt-0.5">{weightLbs} LBS</span>
        <span className="border-t border-cyan-400/30 pt-0.5">BMI {bmi}</span>
        <span className="border-b border-cyan-400/50 pb-0.5">BASE 0.0m</span>
      </div>

      {/* Three.js WebGL Bloom Stage */}
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
