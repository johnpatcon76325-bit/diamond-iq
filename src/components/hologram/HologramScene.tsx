import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Handedness, JointZoneId, MechanicMode, PoseFrame, PowerTier } from '../../types/domain';
import {
  isWebGLAvailable,
  landmarksToHologramPose,
  POWER_TIER_COLORS,
  type HologramPose,
  type Vec3,
} from './hologramUtils';
import {
  createAthleteRigInstance,
  loadAthleteTemplate,
  retargetAthleteRig,
  type AthleteRigInstance,
} from './athleteRig';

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
  videoUrl?: string;
  videoTimeSec?: number;
  videoDigitalizeBlend?: number;
}

const DEFAULT_TIERS: Record<JointZoneId, PowerTier> = {
  rearHip: 'green',
  pelvisCore: 'yellow',
  frontKnee: 'green',
  shoulders: 'green',
  handsArm: 'yellow',
};

function orientCylinder(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.05, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

/**
 * Cinema-grade Skinned 3D Sculpted Human Hologram Viewer:
 * Loads our CC0 high-polygon rigged MakeHuman/MPFB athletic human (.glb),
 * retargets all 33 pose landmarks onto its 53-bone skeleton in real time,
 * and shades the real human musculature with our smooth integrated
 * Green -> Yellow -> Orange -> Red thermal gradient + electric-cyan Fresnel rim.
 */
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
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk, setWebglOk] = useState<boolean>(() => isWebGLAvailable());
  const [rigLoading, setRigLoading] = useState<boolean>(true);
  const orbitRef = useRef({ yaw: 0.35, pitch: 0.12, dragging: false, lastX: 0, lastY: 0 });

  const pose = useMemo(
    () => landmarksToHologramPose(frame, mode, handedness),
    [frame, mode, handedness]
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
      orbitRef.current.yaw = 0.45;
      orbitRef.current.pitch = 0.12;
    } else if (cameraPreset === 'front') {
      orbitRef.current.yaw = Math.PI / 2;
      orbitRef.current.pitch = 0.08;
    } else {
      orbitRef.current.yaw = 0.2;
      orbitRef.current.pitch = 1.02;
    }
  }, [cameraPreset]);

  const liveRef = useRef({
    pose,
    ghostPose,
    mode,
    handedness,
    athleteWeightLbs,
    jointTiers,
    zoneScores,
    rearLoadPct,
    frontLoadPct,
  });
  liveRef.current = {
    pose,
    ghostPose,
    mode,
    handedness,
    athleteWeightLbs,
    jointTiers,
    zoneScores,
    rearLoadPct,
    frontLoadPct,
  };

  useEffect(() => {
    if (!webglOk || !containerRef.current) return;
    const container = containerRef.current;
    const width = Math.max(280, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglOk(false);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x010713, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Subtle bloom so electric-cyan Fresnel edges & bat glow cleanly without washing out muscle colors
    let composer: EffectComposer | null = null;
    try {
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.38, 0.45, 0.52);
      composer = new EffectComposer(renderer);
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
    } catch {
      composer = null;
    }

    // Studio 3-point athletic lighting so every sculpted pectoral, ab, bicep, quad & calf reads sharply
    const ambLight = new THREE.AmbientLight(0xd8f3ff, 0.65);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    keyLight.position.set(2.4, 3.6, 2.8);
    const rimLight = new THREE.DirectionalLight(0x38f6ff, 1.35);
    rimLight.position.set(-2.6, 2.2, -2.4);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    fillLight.position.set(-1.5, 1.2, 2.5);
    scene.add(ambLight, keyLight, rimLight, fillLight);

    // Sci-Fi Floor Calibration Grid + Rotating Scanner Rings
    const grid = new THREE.GridHelper(6.5, 28, 0x00e5ff, 0x09203f);
    grid.position.y = 0;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.24;
    });
    scene.add(grid);

    const scanMat = new THREE.MeshBasicMaterial({
      color: 0x38f6ff,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const outerScan = new THREE.Mesh(new THREE.RingGeometry(0.95, 0.98, 64), scanMat);
    outerScan.rotation.x = -Math.PI / 2;
    outerScan.position.y = 0.006;
    const innerScan = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.56, 48), scanMat);
    innerScan.rotation.x = -Math.PI / 2;
    innerScan.position.y = 0.008;
    scene.add(outerScan, innerScan);

    // Dynamic Rear & Front Ground-Force Weight Rings beneath cleats
    const rearRing = new THREE.Mesh(
      new THREE.RingGeometry(0.09, 0.165, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38f6ff,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    rearRing.rotation.x = -Math.PI / 2;
    const frontRing = new THREE.Mesh(
      new THREE.RingGeometry(0.09, 0.165, 32),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    frontRing.rotation.x = -Math.PI / 2;
    scene.add(rearRing, frontRing);

    // Holographic Baseball Bat & Release Trajectory Arc
    const batGeo = new THREE.CylinderGeometry(0.032, 0.015, 1, 18);
    const batMat = new THREE.MeshStandardMaterial({
      color: 0x38f6ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    const batMesh = new THREE.Mesh(batGeo, batMat);
    scene.add(batMesh);

    const arcGeo = new THREE.BufferGeometry();
    const arcLine = new THREE.Line(
      arcGeo,
      new THREE.LineBasicMaterial({
        color: 0x38f6ff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(arcLine);

    // Subtle glowing internal spinal kinetic pulse trail
    const spineParticlesCount = 64;
    const spinePosArr = new Float32Array(spineParticlesCount * 3);
    const spinePartGeo = new THREE.BufferGeometry();
    spinePartGeo.setAttribute('position', new THREE.BufferAttribute(spinePosArr, 3));
    const spinePartMat = new THREE.PointsMaterial({
      color: 0x7bfaff,
      size: 0.026,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spineParticles = new THREE.Points(spinePartGeo, spinePartMat);
    scene.add(spineParticles);

    // Async Load Real CC0 Sculpted High-Poly Rigged Human (.glb)
    let studentRig: AthleteRigInstance | null = null;
    let ghostRig: AthleteRigInstance | null = null;
    let disposed = false;

    setRigLoading(true);
    loadAthleteTemplate()
      .then((gltf) => {
        if (disposed) return;
        studentRig = createAthleteRigInstance(gltf, liveRef.current.athleteWeightLbs, false);
        scene.add(studentRig.root);

        ghostRig = createAthleteRigInstance(gltf, 185, true);
        ghostRig.root.visible = false;
        scene.add(ghostRig.root);
        setRigLoading(false);
      })
      .catch(() => {
        if (!disposed) setRigLoading(false);
      });

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const elapsed = clock.getElapsedTime();
      const {
        pose: p,
        ghostPose: gp,
        mode: curMode,
        handedness: hand,
        jointTiers: tiers,
        zoneScores: scores,
        rearLoadPct: rPct,
        frontLoadPct: fPct,
      } = liveRef.current;

      const dist = compact ? 3.2 : 2.95;
      const { yaw, pitch } = orbitRef.current;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        0.96 + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, 0.92, 0);

      outerScan.rotation.z = elapsed * 0.2;
      innerScan.rotation.z = -elapsed * 0.35;

      if (studentRig) {
        studentRig.uniforms.uTime.value = elapsed;
        const solved = retargetAthleteRig(studentRig, p, hand, tiers, scores);

        // Ground weight-load force rings directly beneath real skinned feet
        const isR = hand === 'R';
        const rearFoot = isR ? solved.footR : solved.footL;
        const frontFoot = isR ? solved.footL : solved.footR;
        rearRing.position.set(rearFoot.x, 0.015, rearFoot.z);
        rearRing.scale.setScalar(0.55 + (rPct / 100) * 1.15);
        frontRing.position.set(frontFoot.x, 0.015, frontFoot.z);
        frontRing.scale.setScalar(0.55 + (fPct / 100) * 1.15);

        // Holographic bat attached right to the skinned athlete's real hands
        if (curMode === 'hitting') {
          batMesh.visible = true;
          arcLine.visible = false;
          const handle = solved.handL.clone().add(solved.handR).multiplyScalar(0.5);
          const elbowMid = solved.elbowL.clone().add(solved.elbowR).multiplyScalar(0.5);
          const batDir = handle.clone().sub(elbowMid);
          batDir.y += 0.16;
          if (batDir.lengthSq() < 0.002) batDir.set(0, 1, 0.3);
          batDir.normalize();
          const tip = handle.clone().addScaledVector(batDir, 0.86);
          orientCylinder(batMesh, handle, tip);
        } else {
          batMesh.visible = false;
          arcLine.visible = true;
          const throwHand = isR ? solved.handR : solved.handL;
          const dirSign = isR ? 1 : -1;
          arcGeo.setFromPoints([
            throwHand,
            new THREE.Vector3(throwHand.x + dirSign * 0.38, throwHand.y + 0.08, throwHand.z + 0.14),
            new THREE.Vector3(throwHand.x + dirSign * 0.85, throwHand.y + 0.01, throwHand.z + 0.25),
          ]);
        }

        // Stream glowing kinetic pulses up the real skinned spine chain
        if (solved.spinePoints.length >= 4) {
          const curve = new THREE.CatmullRomCurve3(solved.spinePoints);
          const posAttr = spinePartGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < spineParticlesCount; i++) {
            const u = (i / spineParticlesCount + elapsed * 0.4) % 1;
            const pt = curve.getPoint(u);
            posAttr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          posAttr.needsUpdate = true;
        }
      }

      // Optional Gold Pro Ghost overlay using the exact same sculpted 3D human!
      if (ghostRig) {
        if (gp) {
          ghostRig.root.visible = true;
          ghostRig.uniforms.uTime.value = elapsed;
          retargetAthleteRig(ghostRig, gp, hand, DEFAULT_TIERS);
        } else {
          ghostRig.root.visible = false;
        }
      }

      if (composer) composer.render();
      else renderer.render(scene, camera);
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
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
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

  // Graceful Canvas2D Fallback (for non-WebGL / jsdom unit tests)
  useEffect(() => {
    if (webglOk || !canvas2dRef.current) return;
    const canvas = canvas2dRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#010713';
    ctx.fillRect(0, 0, w, h);

    const toScreen = (v: Vec3) => ({ x: w / 2 + v.x * 165, y: h * 0.88 - v.y * 165 });
    const drawPose = (p: HologramPose, stroke: string) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 4;
      const links: [number, number][] = [
        [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
        [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
      ];
      for (const [a, b] of links) {
        const pa = toScreen(p.joints[a]);
        const pb = toScreen(p.joints[b]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
    };
    drawPose(pose, POWER_TIER_COLORS[jointTiers.pelvisCore].hex);
  }, [webglOk, pose, jointTiers]);

  return (
    <div
      className="relative w-full h-full min-h-[280px] bg-[#010713] overflow-hidden select-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        orbitRef.current.dragging = true;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
      }}
      onPointerMove={(e) => {
        if (!orbitRef.current.dragging) return;
        const dx = e.clientX - orbitRef.current.lastX;
        const dy = e.clientY - orbitRef.current.lastY;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        orbitRef.current.yaw -= dx * 0.01;
        orbitRef.current.pitch = Math.max(-0.15, Math.min(1.2, orbitRef.current.pitch + dy * 0.007));
      }}
      onPointerUp={() => {
        orbitRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        orbitRef.current.dragging = false;
      }}
    >
      {webglOk ? (
        <>
          <div ref={containerRef} className="w-full h-full" />
          {rigLoading && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#010713]/75 text-cyan-300 font-mono text-xs">
              Loading Sculpted 3D Athlete Mesh...
            </div>
          )}
        </>
      ) : (
        <canvas ref={canvas2dRef} width={640} height={420} className="w-full h-full object-contain" />
      )}
    </div>
  );
};
