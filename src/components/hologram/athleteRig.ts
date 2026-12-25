import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Handedness, JointZoneId, PowerTier } from '../../types/domain';
import { getZoneAnchorPosition, tierToApproxScore, type HologramPose } from './hologramUtils';

let cachedGltfPromise: Promise<GLTF> | null = null;

export function loadAthleteTemplate(): Promise<GLTF> {
  if (!cachedGltfPromise) {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL || './';
    cachedGltfPromise = loader.loadAsync(`${base}models/athlete.glb`);
  }
  return cachedGltfPromise;
}

export interface ThermalShaderUniforms {
  uTime: { value: number };
  uHeadY: { value: number };
  uRimColor: { value: THREE.Color };
  uUseThermal: { value: number };
  uGhostOpacity: { value: number };
  uZonePos: { value: THREE.Vector3[] };
  uZoneScore: { value: number[] };
}

export interface AthleteRigInstance {
  root: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  restLocalQuats: Record<string, THREE.Quaternion>;
  restPelvisPos: THREE.Vector3;
  restHipAxis: THREE.Vector3; // Left hip - Right hip in rest world space
  uniforms: ThermalShaderUniforms;
  materials: THREE.Material[];
}

const TRACKED_BONE_NAMES = [
  'Root',
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'ball_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'ball_r',
] as const;

const HIDDEN_AUX_MESHES = new Set(['Eyebrows', 'Eyelashes', 'Teeth', 'Tongue']);

/**
 * Builds a MeshStandardMaterial augmented via onBeforeCompile so it keeps 100% of
 * Three.js's built-in 53-bone GPU vertex skinning, morph targets, and real sculpted
 * human mesh normals while rendering our seamless Green -> Yellow -> Orange -> Red
 * thermal muscle gradient + electric-cyan Fresnel hologram rim & geodesic lines.
 */
function createSkinnedHoloMaterial(isGhost: boolean): {
  material: THREE.MeshStandardMaterial;
  uniforms: ThermalShaderUniforms;
} {
  const uniforms: ThermalShaderUniforms = {
    uTime: { value: 0 },
    uHeadY: { value: 1.48 },
    uRimColor: { value: new THREE.Color(isGhost ? '#fde68a' : '#5ef6ff') },
    uUseThermal: { value: isGhost ? 0.0 : 1.0 },
    uGhostOpacity: { value: isGhost ? 0.36 : 0.96 },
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
  };

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isGhost ? '#fbbf24' : '#7dd3fc'),
    roughness: 0.42,
    metalness: 0.14,
    transparent: true,
    opacity: isGhost ? 0.36 : 0.98,
    depthWrite: !isGhost,
    side: THREE.FrontSide,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uHeadY = uniforms.uHeadY;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uUseThermal = uniforms.uUseThermal;
    shader.uniforms.uGhostOpacity = uniforms.uGhostOpacity;
    shader.uniforms.uZonePos = uniforms.uZonePos;
    shader.uniforms.uZoneScore = uniforms.uZoneScore;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHoloWorldPos;
        varying vec3 vHoloLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHoloLocalPos = position;`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 holoWorld = modelMatrix * vec4( transformed, 1.0 );
        vHoloWorldPos = holoWorld.xyz;
        #include <project_vertex>`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uHeadY;
        uniform vec3 uRimColor;
        uniform float uUseThermal;
        uniform float uGhostOpacity;
        uniform vec3 uZonePos[5];
        uniform float uZoneScore[5];
        varying vec3 vHoloWorldPos;
        varying vec3 vHoloLocalPos;

        vec3 holoScoreToRgb(float s) {
          vec3 cRed = vec3(0.95, 0.18, 0.18);
          vec3 cOrange = vec3(0.98, 0.45, 0.08);
          vec3 cYellow = vec3(0.94, 0.79, 0.08);
          vec3 cGreen = vec3(0.09, 0.85, 0.41);
          if (s < 52.0) return mix(cRed, cOrange, clamp((s - 32.0) / 20.0, 0.0, 1.0));
          if (s < 74.0) return mix(cOrange, cYellow, clamp((s - 52.0) / 22.0, 0.0, 1.0));
          return mix(cYellow, cGreen, clamp((s - 74.0) / 18.0, 0.0, 1.0));
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 hNorm = normalize( normal );
        vec3 hView = normalize( vViewPosition );
        float hNdotV = clamp( abs( dot( hNorm, hView ) ), 0.0, 1.0 );
        float hFresnel = pow( 1.0 - hNdotV, 2.2 );
        float hHotRim = pow( 1.0 - hNdotV, 4.3 );

        // Sculpted anatomical muscle shading derived from Three.js real PBR lighting on the high-poly mesh
        float pbrShade = clamp( dot( outgoingLight, vec3(0.28, 0.56, 0.16) ) * 1.38 + 0.22, 0.20, 1.34 );

        // Fine futuristic geodesic contour lines anchored to rest-pose anatomy (zero UV seams, moves with skin)
        float geoLat = smoothstep( 0.945, 0.996, abs( sin( vHoloLocalPos.y * 48.0 ) ) );
        float geoLon = smoothstep( 0.955, 0.996, abs( sin( atan( vHoloLocalPos.x, vHoloLocalPos.z + 0.0001 ) * 14.0 ) ) );
        float geoGrid = max( geoLat, geoLon ) * 0.21;

        if ( uUseThermal > 0.5 ) {
          float wSum = 0.001;
          float sSum = 80.0 * 0.001;
          for ( int i = 0; i < 5; i++ ) {
            vec3 d = vHoloWorldPos - uZonePos[i];
            float wt = exp( -dot(d, d) / ( 2.0 * 0.34 * 0.34 ) );
            wSum += wt;
            sSum += wt * uZoneScore[i];
          }
          float localScore = sSum / wSum;
          vec3 thermalCol = holoScoreToRgb( localScore );

          // Keep head & upper face in pure glowing holographic cyan while musculature displays smooth gradient
          float bodyMask = smoothstep( uHeadY + 0.07, uHeadY - 0.06, vHoloWorldPos.y );
          vec3 holoCyanBase = vec3( 0.06, 0.44, 0.80 );
          vec3 baseTone = mix( holoCyanBase, thermalCol, bodyMask * 0.86 ) * pbrShade;
          vec3 rimTint = mix( thermalCol, uRimColor, 0.64 );
          float sweep = smoothstep( 0.96, 1.0, sin( vHoloWorldPos.y * 3.0 - uTime * 1.6 ) ) * 0.14;

          outgoingLight = baseTone + rimTint * ( hFresnel * 0.64 + hHotRim * 0.48 ) + uRimColor * ( geoGrid + sweep );
          diffuseColor.a = clamp( 0.86 + hFresnel * 0.14, 0.82, 0.98 );
        } else {
          vec3 ghostGold = vec3( 0.96, 0.72, 0.18 );
          outgoingLight = ghostGold * ( 0.45 * pbrShade + hFresnel * 0.95 ) + uRimColor * ( hHotRim * 0.5 + geoGrid * 0.6 );
          diffuseColor.a = clamp( ( 0.22 + hFresnel * 0.68 ) * uGhostOpacity, 0.12, 0.72 );
        }
        #include <opaque_fragment>`
      );
  };

  return { material, uniforms };
}

/**
 * Clones the cached CC0 MakeHuman/MPFB sculpted human GLB, applies athletic male
 * muscle-tone morph targets scaled to athleteWeightLbs, installs the custom skinned
 * holographic thermal shader, and captures rest-pose bone invariants for retargeting.
 */
export function createAthleteRigInstance(
  gltf: GLTF,
  athleteWeightLbs = 175,
  isGhost = false
): AthleteRigInstance {
  const root = SkeletonUtils.clone(gltf.scene);
  const { material, uniforms } = createSkinnedHoloMaterial(isGhost);
  const materials: THREE.Material[] = [material];

  // Athletic build morph weights derived from coach-entered player weight
  const weightNorm = Math.max(-0.5, Math.min(0.65, (athleteWeightLbs - 175) / 65));

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (HIDDEN_AUX_MESHES.has(mesh.name)) {
        mesh.visible = false;
        return;
      }
      mesh.material = material;
      mesh.frustumCulled = false;

      // Apply sculpted athletic male morph targets right on the skinned mesh
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (dict && inf) {
        const setMorph = (name: string, val: number) => {
          const idx = dict[name];
          if (idx !== undefined && idx < inf.length) inf[idx] = val;
        };
        setMorph('gender_male', 1.0);
        setMorph('gender_female', 0.0);
        setMorph('muscle_max', 0.86);
        setMorph('corr_gender_male__muscle_max', 0.86);
        setMorph('proportions_ideal', 0.45);
        if (weightNorm > 0) {
          setMorph('weight_max', weightNorm * 0.55);
          setMorph('corr_gender_male__weight_max', weightNorm * 0.55);
          setMorph('corr_weight_max__muscle_max', weightNorm * 0.45);
        } else if (weightNorm < 0) {
          setMorph('weight_min', Math.abs(weightNorm) * 0.5);
          setMorph('corr_gender_male__weight_min', Math.abs(weightNorm) * 0.5);
        }
      }
    }
  });

  // Index skeleton bones & capture exact T/A-pose rest transforms
  const bones: Record<string, THREE.Bone> = {};
  const restLocalQuats: Record<string, THREE.Quaternion> = {};
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && TRACKED_BONE_NAMES.includes(obj.name as (typeof TRACKED_BONE_NAMES)[number])) {
      bones[obj.name] = obj as THREE.Bone;
      restLocalQuats[obj.name] = obj.quaternion.clone();
    }
  });

  root.updateMatrixWorld(true);
  const restPelvisPos = bones.pelvis ? bones.pelvis.position.clone() : new THREE.Vector3(0, 0, 0.874);

  const pThighL = new THREE.Vector3();
  const pThighR = new THREE.Vector3();
  let restHipAxis = new THREE.Vector3(1, 0, 0);
  if (bones.thigh_l && bones.thigh_r) {
    bones.thigh_l.getWorldPosition(pThighL);
    bones.thigh_r.getWorldPosition(pThighR);
    restHipAxis = pThighL.clone().sub(pThighR).normalize();
  }

  return {
    root,
    bones,
    restLocalQuats,
    restPelvisPos,
    restHipAxis,
    uniforms,
    materials,
  };
}

// Reusable scratch vectors/quaternions (zero per-frame GC allocation!)
const _vBone = new THREE.Vector3();
const _vChild = new THREE.Vector3();
const _vCurDir = new THREE.Vector3();
const _vTgtDir = new THREE.Vector3();
const _qDelta = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qCurWorld = new THREE.Quaternion();
const _qNextWorld = new THREE.Quaternion();
const _vUp = new THREE.Vector3(0, 1, 0);

/**
 * Rotates a bone cleanly in world space so the vector (bone -> childBone) aligns with targetWorldDir,
 * completely invariant to Blender/glTF rest-pose bone rolls and parent hierarchy rotations.
 */
function aimBoneWorld(
  bone: THREE.Bone | undefined,
  childBone: THREE.Bone | undefined,
  targetWorldDir: THREE.Vector3,
  blendWeight = 1.0
) {
  if (!bone || !childBone || !bone.parent) return;
  bone.updateMatrixWorld(true);
  bone.getWorldPosition(_vBone);
  childBone.getWorldPosition(_vChild);
  _vCurDir.subVectors(_vChild, _vBone);
  if (_vCurDir.lengthSq() < 1e-6 || targetWorldDir.lengthSq() < 1e-6) return;
  _vCurDir.normalize();
  _vTgtDir.copy(targetWorldDir).normalize();

  _qDelta.setFromUnitVectors(_vCurDir, _vTgtDir);
  if (blendWeight < 0.999) {
    _qDelta.slerp(new THREE.Quaternion(), 1 - blendWeight);
  }
  bone.parent.getWorldQuaternion(_qParentWorld);
  bone.getWorldQuaternion(_qCurWorld);
  _qNextWorld.multiplyQuaternions(_qDelta, _qCurWorld);
  bone.quaternion.copy(_qParentWorld.invert().multiply(_qNextWorld));
  bone.updateMatrixWorld(true);
}

/**
 * Applies a world-space delta quaternion cleanly onto a bone.
 */
function applyWorldDeltaToBone(bone: THREE.Bone | undefined, worldDelta: THREE.Quaternion) {
  if (!bone || !bone.parent) return;
  bone.updateMatrixWorld(true);
  bone.parent.getWorldQuaternion(_qParentWorld);
  bone.getWorldQuaternion(_qCurWorld);
  _qNextWorld.multiplyQuaternions(worldDelta, _qCurWorld);
  bone.quaternion.copy(_qParentWorld.invert().multiply(_qNextWorld));
  bone.updateMatrixWorld(true);
}

/**
 * Retargets a live 33-joint HologramPose onto the 53-bone sculpted 3D human skeleton,
 * updates the 5 thermal gradient zone anchors directly from the deformed bones,
 * and grounds the feet solidly on y = 0.
 */
export function retargetAthleteRig(
  rig: AthleteRigInstance,
  pose: HologramPose,
  handedness: Handedness,
  jointTiers: Record<JointZoneId, PowerTier>,
  zoneScores?: Record<JointZoneId, number>
): {
  handL: THREE.Vector3;
  handR: THREE.Vector3;
  elbowL: THREE.Vector3;
  elbowR: THREE.Vector3;
  footL: THREE.Vector3;
  footR: THREE.Vector3;
  spinePoints: THREE.Vector3[];
} {
  const { bones, restLocalQuats, root } = rig;

  // 1. Reset to clean rest pose before solving this frame
  root.position.set(0, 0, 0);
  for (const [name, q] of Object.entries(restLocalQuats)) {
    if (bones[name]) bones[name].quaternion.copy(q);
  }
  if (bones.pelvis) bones.pelvis.position.copy(rig.restPelvisPos);
  root.updateMatrixWorld(true);

  const jv = (idx: number) => new THREE.Vector3(pose.joints[idx].x, pose.joints[idx].y, pose.joints[idx].z);

  // 2. Rotate Pelvis cleanly around vertical Y to match athlete's real horizontal hip facing angle
  const hipL = jv(23);
  const hipR = jv(24);
  const liveHipAxis = hipL.clone().sub(hipR);
  liveHipAxis.y = 0;
  if (liveHipAxis.lengthSq() > 1e-5) {
    liveHipAxis.normalize();
    const restFlat = rig.restHipAxis.clone();
    restFlat.y = 0;
    restFlat.normalize();
    const crossY = restFlat.x * liveHipAxis.z - restFlat.z * liveHipAxis.x;
    const dot = Math.max(-1, Math.min(1, restFlat.dot(liveHipAxis)));
    const yawRad = Math.atan2(-crossY, dot);
    const yawDelta = new THREE.Quaternion().setFromAxisAngle(_vUp, yawRad);
    applyWorldDeltaToBone(bones.pelvis, yawDelta);
  }

  // 3. Distribute Torso Lean + Real Hip-Shoulder Twist (X-Factor Separation!) across Spine 01 -> 02 -> 03
  const shL = jv(11);
  const shR = jv(12);
  const pelvisMid = hipL.clone().add(hipR).multiplyScalar(0.5);
  const shMid = shL.clone().add(shR).multiplyScalar(0.5);
  const targetTorsoUp = shMid.clone().sub(pelvisMid);

  if (targetTorsoUp.lengthSq() > 1e-5) {
    aimBoneWorld(bones.spine_01, bones.spine_03, targetTorsoUp, 0.35);
    aimBoneWorld(bones.spine_02, bones.neck_01, targetTorsoUp, 0.45);
    aimBoneWorld(bones.spine_03, bones.neck_01, targetTorsoUp, 0.65);
  }

  // Apply rotational shoulder-to-hip separation twist cleanly across the thoracic spine
  const liveShAxis = shL.clone().sub(shR);
  liveShAxis.y = 0;
  if (liveShAxis.lengthSq() > 1e-5 && bones.upperarm_l && bones.upperarm_r) {
    liveShAxis.normalize();
    const curShL = new THREE.Vector3();
    const curShR = new THREE.Vector3();
    bones.upperarm_l.getWorldPosition(curShL);
    bones.upperarm_r.getWorldPosition(curShR);
    const curShAxis = curShL.sub(curShR);
    curShAxis.y = 0;
    if (curShAxis.lengthSq() > 1e-5) {
      curShAxis.normalize();
      const crossY = curShAxis.x * liveShAxis.z - curShAxis.z * liveShAxis.x;
      const dot = Math.max(-1, Math.min(1, curShAxis.dot(liveShAxis)));
      const twistRad = Math.max(-1.15, Math.min(1.15, Math.atan2(-crossY, dot)));
      const qTwist1 = new THREE.Quaternion().setFromAxisAngle(_vUp, twistRad * 0.3);
      const qTwist2 = new THREE.Quaternion().setFromAxisAngle(_vUp, twistRad * 0.35);
      const qTwist3 = new THREE.Quaternion().setFromAxisAngle(_vUp, twistRad * 0.35);
      applyWorldDeltaToBone(bones.spine_01, qTwist1);
      applyWorldDeltaToBone(bones.spine_02, qTwist2);
      applyWorldDeltaToBone(bones.spine_03, qTwist3);
    }
  }

  // 4. Aim Neck & Head toward real head direction
  const headPos = jv(0);
  aimBoneWorld(bones.neck_01, bones.head, headPos.clone().sub(shMid), 0.72);

  // 5. Aim Arms (UpperArm -> ForeArm -> Hand) cleanly parent-to-child
  aimBoneWorld(bones.upperarm_l, bones.lowerarm_l, jv(13).sub(shL));
  aimBoneWorld(bones.lowerarm_l, bones.hand_l, jv(15).sub(jv(13)));
  aimBoneWorld(bones.upperarm_r, bones.lowerarm_r, jv(14).sub(shR));
  aimBoneWorld(bones.lowerarm_r, bones.hand_r, jv(16).sub(jv(14)));

  // 6. Aim Legs (Thigh -> Calf -> Foot) cleanly parent-to-child
  aimBoneWorld(bones.thigh_l, bones.calf_l, jv(25).sub(hipL));
  aimBoneWorld(bones.calf_l, bones.foot_l, jv(27).sub(jv(25)));
  aimBoneWorld(bones.thigh_r, bones.calf_r, jv(26).sub(hipR));
  aimBoneWorld(bones.calf_r, bones.foot_r, jv(28).sub(jv(26)));

  // 7. Ground lowest cleat solidly onto y = 0.04 and center horizontally over stance midpoint
  root.updateMatrixWorld(true);
  const footL = new THREE.Vector3();
  const footR = new THREE.Vector3();
  if (bones.foot_l) bones.foot_l.getWorldPosition(footL);
  if (bones.foot_r) bones.foot_r.getWorldPosition(footR);
  const minFootY = Math.min(footL.y, footR.y);
  const stanceMidX = (footL.x + footR.x) / 2;
  const stanceMidZ = (footL.z + footR.z) / 2;
  root.position.set(-stanceMidX * 0.55, 0.055 - minFootY, -stanceMidZ * 0.55);
  root.updateMatrixWorld(true);

  // Re-read world bone positions AFTER grounding for bat, rings, spine & thermal gradient anchors
  const worldPos = (name: string, fallback: THREE.Vector3) => {
    const out = fallback.clone();
    if (bones[name]) bones[name].getWorldPosition(out);
    return out;
  };

  const handL = worldPos('hand_l', jv(15));
  const handR = worldPos('hand_r', jv(16));
  const elbowL = worldPos('lowerarm_l', jv(13));
  const elbowR = worldPos('lowerarm_r', jv(14));
  const gFootL = worldPos('foot_l', jv(27));
  const gFootR = worldPos('foot_r', jv(28));
  const gKneeL = worldPos('calf_l', jv(25));
  const gKneeR = worldPos('calf_r', jv(26));
  const gHipL = worldPos('thigh_l', hipL);
  const gHipR = worldPos('thigh_r', hipR);
  const gPelvis = worldPos('pelvis', pelvisMid);
  const gSpine1 = worldPos('spine_01', pelvisMid);
  const gSpine2 = worldPos('spine_02', shMid);
  const gSpine3 = worldPos('spine_03', shMid);
  const gNeck = worldPos('neck_01', headPos);

  // 8. Feed the 5 exact live bone world positions, head threshold & scores into the skinned thermal shader!
  rig.uniforms.uHeadY.value = gNeck.y + 0.05;
  const isR = handedness === 'R';
  const zoneWorldPositions: Record<JointZoneId, THREE.Vector3> = {
    rearHip: isR ? gHipR : gHipL,
    pelvisCore: gSpine2,
    frontKnee: isR ? gKneeL : gKneeR,
    shoulders: gSpine3,
    handsArm: isR ? handR : handL,
  };
  const zones: JointZoneId[] = ['rearHip', 'pelvisCore', 'frontKnee', 'shoulders', 'handsArm'];
  zones.forEach((z, idx) => {
    const pos = zoneWorldPositions[z] ?? new THREE.Vector3(
      getZoneAnchorPosition(pose, z, handedness).x,
      getZoneAnchorPosition(pose, z, handedness).y,
      getZoneAnchorPosition(pose, z, handedness).z
    );
    rig.uniforms.uZonePos.value[idx].copy(pos);
    const tierScore = tierToApproxScore(jointTiers[z]);
    rig.uniforms.uZoneScore.value[idx] =
      zoneScores && Number.isFinite(zoneScores[z])
        ? zoneScores[z] * 0.72 + tierScore * 0.28
        : tierScore;
  });

  const rearFoot = isR ? gFootR : gFootL;
  const rearKnee = isR ? gKneeR : gKneeL;
  const rearHip = isR ? gHipR : gHipL;
  const rearElbow = isR ? elbowR : elbowL;
  const rearHand = isR ? handR : handL;

  return {
    handL,
    handR,
    elbowL,
    elbowR,
    footL: gFootL,
    footR: gFootR,
    spinePoints: [rearFoot, rearKnee, rearHip, gPelvis, gSpine1, gSpine2, gSpine3, gNeck, rearElbow, rearHand],
  };
}
