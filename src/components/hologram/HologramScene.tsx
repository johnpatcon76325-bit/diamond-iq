import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Handedness, JointZoneId, MechanicMode, PoseFrame, PowerTier } from '../../types/domain';
import {
  getZoneAnchorPosition,
  isWebGLAvailable,
  landmarksToHologramPose,
  POWER_TIER_COLORS,
  type HologramPose,
  type Vec3,
} from './hologramUtils';

export type HologramCameraPreset = 'match' | 'threeQuarter' | 'front' | 'overhead';

interface HologramSceneProps {
  frame?: PoseFrame;
  ghostProFrame?: PoseFrame;
  mode: MechanicMode;
  handedness: Handedness;
  jointTiers?: Record<JointZoneId, PowerTier>;
  rearLoadPct?: number;
  frontLoadPct?: number;
  cameraPreset?: HologramCameraPreset;
  compact?: boolean;
}

const ANATOMICAL_LIMBS: { a: number; b: number; rTop: number; rBot: number }[] = [
  // Upper arms & forearms
  { a: 11, b: 13, rTop: 0.056, rBot: 0.044 },
  { a: 13, b: 15, rTop: 0.043, rBot: 0.032 },
  { a: 12, b: 14, rTop: 0.056, rBot: 0.044 },
  { a: 14, b: 16, rTop: 0.043, rBot: 0.032 },
  // Thighs & calves
  { a: 23, b: 25, rTop: 0.088, rBot: 0.062 },
  { a: 25, b: 27, rTop: 0.058, rBot: 0.04 },
  { a: 24, b: 26, rTop: 0.088, rBot: 0.062 },
  { a: 26, b: 28, rTop: 0.058, rBot: 0.04 },
];

const FRESNEL_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying float vWorldY;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vWorldY = (modelMatrix * vec4(position, 1.0)).y;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRESNEL_FRAGMENT = `
  uniform vec3 uColor;
  uniform vec3 uRimColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying float vWorldY;
  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 2.2);
    float scan = 0.88 + 0.12 * sin(vWorldY * 38.0 - uTime * 3.5);
    vec3 finalColor = mix(uColor, uRimColor, fresnel) * scan;
    float alpha = clamp((0.24 + fresnel * 0.78) * uOpacity, 0.08, 0.96);
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

function createFresnelMaterial(coreHex: string, rimHex: string, opacity = 0.92): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
    },
    vertexShader: FRESNEL_VERTEX,
    fragmentShader: FRESNEL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function positionLimbMesh(mesh: THREE.Mesh, a: Vec3, b: Vec3) {
  const va = new THREE.Vector3(a.x, a.y, a.z);
  const vb = new THREE.Vector3(b.x, b.y, b.z);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = Math.max(0.02, dir.length());
  mesh.position.copy(va).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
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
  jointTiers = DEFAULT_TIERS,
  rearLoadPct = 55,
  frontLoadPct = 45,
  cameraPreset = 'threeQuarter',
  compact = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk, setWebglOk] = useState<boolean>(() => isWebGLAvailable());
  const orbitRef = useRef({ yaw: 0.35, pitch: 0.14, dragging: false, lastX: 0, lastY: 0 });

  const pose = useMemo(
    () => landmarksToHologramPose(frame, mode, handedness),
    [frame, mode, handedness]
  );
  const ghostPose = useMemo(
    () => (ghostProFrame ? landmarksToHologramPose(ghostProFrame, mode, handedness) : null),
    [ghostProFrame, mode, handedness]
  );

  // Sync preset angles
  useEffect(() => {
    if (cameraPreset === 'match') {
      orbitRef.current.yaw = 0.0;
      orbitRef.current.pitch = 0.08;
    } else if (cameraPreset === 'threeQuarter') {
      orbitRef.current.yaw = 0.42;
      orbitRef.current.pitch = 0.16;
    } else if (cameraPreset === 'front') {
      orbitRef.current.yaw = Math.PI / 2;
      orbitRef.current.pitch = 0.1;
    } else {
      orbitRef.current.yaw = 0.2;
      orbitRef.current.pitch = 1.05;
    }
  }, [cameraPreset]);

  // Keep latest props in a ref so the Three.js animation loop reads fresh pose without recreating WebGL context
  const liveDataRef = useRef({ pose, ghostPose, jointTiers, rearLoadPct, frontLoadPct, handedness });
  liveDataRef.current = { pose, ghostPose, jointTiers, rearLoadPct, frontLoadPct, handedness };

  // Three.js WebGL Futuristic Glowing Blue Hologram Renderer
  useEffect(() => {
    if (!webglOk || !containerRef.current) return;
    const container = containerRef.current;
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 30);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglOk(false);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x050914, 1);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Subtle futuristic floor grid & hologram rings
    const grid = new THREE.GridHelper(6, 24, 0x00e5ff, 0x0f2744);
    grid.position.y = 0;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
    });
    scene.add(grid);

    const holoMat = createFresnelMaterial('#0a469e', '#38e8ff', 0.95);
    const ghostMat = createFresnelMaterial('#78530a', '#fde68a', 0.36);

    // Build sculpted anatomical body parts for Student Hologram
    const studentGroup = new THREE.Group();
    scene.add(studentGroup);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 24), holoMat);
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 1, 14), holoMat);
    const ribcageMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.135, 1, 20, 4), holoMat);
    const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.145, 1, 18), holoMat);
    studentGroup.add(headMesh, neckMesh, ribcageMesh, pelvisMesh);

    const limbMeshes = ANATOMICAL_LIMBS.map((l) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(l.rBot, l.rTop, 1, 16), holoMat);
      studentGroup.add(mesh);
      return mesh;
    });

    // Stylized glowing holographic bat
    const batMat = createFresnelMaterial('#0284c7', '#7dd3fc', 0.85);
    const batMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.016, 1, 14), batMat);
    studentGroup.add(batMesh);

    // Internal Glowing Kinetic Energy Pathways (Spine + Kinetic Chain like reference image!)
    const energyLineGeo = new THREE.BufferGeometry();
    const energyLineMat = new THREE.LineBasicMaterial({
      color: 0xff6b4a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const energyChainLine = new THREE.Line(energyLineGeo, energyLineMat);
    studentGroup.add(energyChainLine);

    // Dynamic Joint Power-Loss Halos (Green / Yellow / Orange / Red)
    const zones: JointZoneId[] = ['rearHip', 'pelvisCore', 'frontKnee', 'shoulders', 'handsArm'];
    const haloMeshes: Record<JointZoneId, THREE.Mesh> = {} as Record<JointZoneId, THREE.Mesh>;
    for (const z of zones) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 18), mat);
      studentGroup.add(sphere);
      haloMeshes[z] = sphere;
    }

    // Ground Weight-Load Force Rings under rear & lead feet
    const rearRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const frontRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const rearFootRing = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.16, 28), rearRingMat);
    rearFootRing.rotation.x = -Math.PI / 2;
    const frontFootRing = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.16, 28), frontRingMat);
    frontFootRing.rotation.x = -Math.PI / 2;
    scene.add(rearFootRing, frontFootRing);

    // Optional Pro Ghost Overlay group (gold/white wireframe hologram)
    const ghostGroup = new THREE.Group();
    scene.add(ghostGroup);
    const ghostHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), ghostMat);
    const ghostTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.125, 1, 14), ghostMat);
    const ghostLimbs = ANATOMICAL_LIMBS.map((l) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(l.rBot * 0.85, l.rTop * 0.85, 1, 12), ghostMat);
      ghostGroup.add(m);
      return m;
    });
    ghostGroup.add(ghostHead, ghostTorso);

    // Release arc for pitching/catching
    const arcGeo = new THREE.BufferGeometry();
    const arcMat = new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 });
    const arcLine = new THREE.Line(arcGeo, arcMat);
    studentGroup.add(arcLine);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      holoMat.uniforms.uTime.value = elapsed;
      ghostMat.uniforms.uTime.value = elapsed;

      const {
        pose: p,
        ghostPose: gp,
        jointTiers: tiers,
        rearLoadPct: rPct,
        frontLoadPct: fPct,
        handedness: hand,
      } = liveDataRef.current;

      // Update camera from orbit
      const dist = compact ? 3.2 : 3.0;
      const { yaw, pitch } = orbitRef.current;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        0.95 + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, 0.92, 0);

      // Update anatomical head, neck, ribcage, pelvis
      const head = p.joints[0];
      headMesh.position.set(head.x, head.y, head.z);
      positionLimbMesh(neckMesh, p.shoulderMid, { x: head.x, y: head.y - 0.08, z: head.z });
      positionLimbMesh(ribcageMesh, p.spineMid, p.shoulderMid);
      positionLimbMesh(pelvisMesh, p.pelvisMid, p.spineMid);

      // Update limbs
      ANATOMICAL_LIMBS.forEach((l, idx) => {
        positionLimbMesh(limbMeshes[idx], p.joints[l.a], p.joints[l.b]);
      });

      // Update bat or release arc
      if (p.batSegment) {
        batMesh.visible = true;
        positionLimbMesh(batMesh, p.batSegment.handle, p.batSegment.tip);
      } else {
        batMesh.visible = false;
      }

      if (p.releaseArc && p.releaseArc.length >= 2) {
        arcLine.visible = true;
        arcGeo.setFromPoints(p.releaseArc.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z)));
      } else {
        arcLine.visible = false;
      }

      // Internal kinetic energy path: rear ankle -> rear knee -> rear hip -> pelvis -> spine -> shoulders -> hands
      const isR = hand === 'R';
      const chainPts = [
        p.joints[isR ? 28 : 27],
        p.joints[isR ? 26 : 25],
        p.joints[isR ? 24 : 23],
        p.pelvisMid,
        p.spineMid,
        p.shoulderMid,
        p.joints[isR ? 14 : 13],
        p.joints[isR ? 16 : 15],
      ].map((v) => new THREE.Vector3(v.x, v.y, v.z));
      energyLineGeo.setFromPoints(chainPts);

      // Color kinetic line by worst active zone so power leaks glow unmistakably
      const tierRank: Record<PowerTier, number> = { red: 3, orange: 2, yellow: 1, green: 0 };
      const worstTier = zones.reduce<PowerTier>(
        (worst, z) => (tierRank[tiers[z]] > tierRank[worst] ? tiers[z] : worst),
        'green'
      );
      energyLineMat.color.set(POWER_TIER_COLORS[worstTier].hex);

      // Update joint halos with subtle pulse
      const pulse = 0.88 + 0.22 * Math.sin(elapsed * 5);
      for (const z of zones) {
        const anchor = getZoneAnchorPosition(p, z, hand);
        const halo = haloMeshes[z];
        halo.position.set(anchor.x, anchor.y, anchor.z);
        const tier = tiers[z];
        const scaleMult = tier === 'red' ? 1.45 : tier === 'orange' ? 1.25 : tier === 'yellow' ? 1.05 : 0.85;
        halo.scale.setScalar(scaleMult * pulse);
        (halo.material as THREE.MeshBasicMaterial).color.set(POWER_TIER_COLORS[tier].hex);
      }

      // Update ground weight-load rings
      const rearAnkle = p.joints[isR ? 28 : 27];
      const leadAnkle = p.joints[isR ? 27 : 28];
      rearFootRing.position.set(rearAnkle.x, 0.015, rearAnkle.z);
      rearFootRing.scale.setScalar(0.6 + (rPct / 100) * 1.15);
      frontFootRing.position.set(leadAnkle.x, 0.015, leadAnkle.z);
      frontFootRing.scale.setScalar(0.6 + (fPct / 100) * 1.15);

      // Update Pro Ghost overlay
      if (gp) {
        ghostGroup.visible = true;
        ghostHead.position.set(gp.joints[0].x, gp.joints[0].y, gp.joints[0].z);
        positionLimbMesh(ghostTorso, gp.pelvisMid, gp.shoulderMid);
        ANATOMICAL_LIMBS.forEach((l, idx) => {
          positionLimbMesh(ghostLimbs[idx], gp.joints[l.a], gp.joints[l.b]);
        });
      } else {
        ghostGroup.visible = false;
      }

      renderer.render(scene, camera);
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
    grad.addColorStop(0, '#0a1f44');
    grad.addColorStop(1, '#050914');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Perspective floor grid
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < w; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, h * 0.88);
      ctx.lineTo(w / 2 + (gx - w / 2) * 0.5, h * 0.65);
      ctx.stroke();
    }

    const toScreen = (v: Vec3) => ({
      x: w / 2 + v.x * 165,
      y: h * 0.88 - v.y * 165,
    });

    const drawPose = (p: HologramPose, stroke: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = stroke;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 10;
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
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(pv.x, pv.y);
      ctx.stroke();

      const hd = toScreen(p.joints[0]);
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(hd.x, hd.y, 16, 0, Math.PI * 2);
      ctx.fill();

      // Bat or release arc
      if (p.batSegment) {
        const bh = toScreen(p.batSegment.handle);
        const bt = toScreen(p.batSegment.tip);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(bh.x, bh.y);
        ctx.lineTo(bt.x, bt.y);
        ctx.stroke();
      }
      ctx.restore();
    };

    if (ghostPose) drawPose(ghostPose, '#FDE68A', 0.35);
    drawPose(pose, '#38E8FF', 0.92);

    // Weight-load foot rings
    const isR = handedness === 'R';
    const rearFoot = toScreen(pose.joints[isR ? 28 : 27]);
    const leadFoot = toScreen(pose.joints[isR ? 27 : 28]);
    ctx.save();
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(rearFoot.x, rearFoot.y + 4, 14 + (rearLoadPct / 100) * 20, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#22C55E';
    ctx.beginPath();
    ctx.ellipse(leadFoot.x, leadFoot.y + 4, 14 + (frontLoadPct / 100) * 20, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Internal kinetic pathway spine
    const chain = [
      pose.joints[isR ? 28 : 27],
      pose.joints[isR ? 24 : 23],
      pose.pelvisMid,
      pose.spineMid,
      pose.shoulderMid,
      pose.joints[isR ? 16 : 15],
    ].map(toScreen);
    ctx.save();
    ctx.strokeStyle = '#F97316';
    ctx.shadowColor = '#F97316';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.beginPath();
    chain.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
    ctx.restore();

    // Draw Green/Yellow/Orange/Red joint power halos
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
  }, [webglOk, pose, ghostPose, jointTiers, handedness, rearLoadPct, frontLoadPct]);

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
      className="relative w-full h-full min-h-[340px] cursor-grab active:cursor-grabbing overflow-hidden bg-[#050914]"
    >
      {/* Subtle sci-fi volumetric glow backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(0, 229, 255, 0.16) 0%, rgba(11, 24, 54, 0.35) 38%, rgba(5, 9, 20, 0.98) 78%)',
        }}
      />
      {webglOk ? (
        <div ref={containerRef} className="relative z-10 w-full h-full" />
      ) : (
        <canvas ref={canvas2dRef} width={640} height={420} className="relative z-10 w-full h-full object-contain" />
      )}
    </div>
  );
};
