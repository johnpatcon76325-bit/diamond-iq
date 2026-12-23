import type {
  BodyCompPlan,
  CoachProfile,
  CoachUpdate,
  DailyQuote,
  Handedness,
  Landmark3D,
  MechanicMode,
  NutritionPlan,
  PoseFrame,
  ProReference,
  ProgressPlan,
  StudentProfile,
  VideoClip,
  WorkoutPlan,
} from '../types/domain';
import { formatLocalDateKey } from './quoteBank';

function makeLandmark(x: number, y: number, z: number, visibility = 0.96): Landmark3D {
  return { x, y, z, visibility };
}

/**
 * Generates an anatomically coherent 33-landmark MediaPipe Pose frame sequence
 * for Hitting, Pitching, or Catching (normalized 2D coords 0..1, 3D world meters).
 * `faultProfile` simulates realistic mechanical leaks (e.g. front knee collapse or lunge).
 */
export function generatePoseSequence(
  mode: MechanicMode,
  handedness: Handedness,
  options: { frameCount?: number; durationSec?: number; faultLevel?: 'pro' | 'good' | 'leak' } = {}
): PoseFrame[] {
  const frameCount = options.frameCount ?? 36;
  const durationSec = options.durationSec ?? 1.8;
  const faultLevel = options.faultLevel ?? 'good';
  const dir = handedness === 'R' ? 1 : -1; // direction toward target (+x for RHH/RHP side view)
  const frames: PoseFrame[] = [];

  for (let i = 0; i < frameCount; i++) {
    const t = i / (frameCount - 1); // 0..1 progress
    const timeSec = Number((t * durationSec).toFixed(3));

    // Base stance anchors (rear foot on left for R, lead foot on right for R)
    let rearFootX = 0.5 - dir * 0.12;
    let leadFootX = 0.5 + dir * 0.14;
    let hipCenterX = 0.5;
    let hipCenterY = 0.56;
    let shoulderCenterY = 0.34;
    let hipYaw = 0; // radians
    let shoulderYaw = 0;
    let leadKneeBend = 0.16;
    let rearKneeBend = 0.22;
    let leadFootLift = 0;
    let handsOffsetX = -dir * 0.12;
    let handsOffsetY = -0.02;
    let handsOffsetZ = 0.08;
    let headShiftX = 0;

    if (mode === 'hitting') {
      // Phase 0..0.28 Load -> 0.28..0.55 Stride -> 0.55..0.78 Launch/Block -> 0.78..1.0 Follow-through
      const loadFactor = Math.sin(Math.min(t / 0.3, 1) * Math.PI * 0.5);
      const shiftFactor = Math.max(0, Math.min(1, (t - 0.25) / 0.5));
      const swingFactor = Math.max(0, Math.min(1, (t - 0.48) / 0.32));

      rearFootX = 0.5 - dir * 0.13;
      leadFootX = 0.5 + dir * (0.1 + 0.12 * Math.min(1, t / 0.48));
      leadFootLift = t > 0.12 && t < 0.44 ? Math.sin(((t - 0.12) / 0.32) * Math.PI) * 0.055 : 0;

      // Center of mass shifts back during load (~68% rear), then forward into contact (~65% front)
      const lungePenalty = faultLevel === 'leak' ? 0.075 : faultLevel === 'good' ? 0.02 : 0;
      hipCenterX =
        0.5 - dir * 0.055 * loadFactor + dir * (0.095 + lungePenalty) * shiftFactor;
      headShiftX = faultLevel === 'leak' ? dir * 0.08 * shiftFactor : dir * 0.015 * shiftFactor;

      // Hip clears BEFORE shoulders (X-factor separation)
      hipYaw = -dir * 0.25 * loadFactor + dir * 1.15 * Math.pow(swingFactor, 0.78);
      const sepLag = faultLevel === 'pro' ? 0.55 : faultLevel === 'good' ? 0.4 : 0.14;
      shoulderYaw =
        -dir * 0.38 * loadFactor +
        dir * 1.25 * Math.pow(Math.max(0, swingFactor - sepLag * 0.25) / (1 - sepLag * 0.25), 0.9);

      // Lead knee firms at launch for pro/good; collapses for leak
      leadKneeBend =
        faultLevel === 'leak'
          ? 0.26 + 0.18 * swingFactor
          : Math.max(0.06, 0.2 - 0.12 * swingFactor);
      rearKneeBend = 0.22 + 0.1 * loadFactor;
      hipCenterY = 0.56 + (faultLevel === 'leak' ? 0.04 * swingFactor : 0);

      // Hands stay loaded near rear shoulder then whip cleanly through zone
      const handAngle = -2.2 + swingFactor * 3.85;
      const castRadius = faultLevel === 'leak' ? 0.21 : 0.14;
      handsOffsetX = dir * Math.cos(handAngle) * castRadius;
      handsOffsetY = -0.03 + Math.sin(handAngle) * 0.07;
      handsOffsetZ = Math.sin(handAngle) * 0.14;
    } else if (mode === 'pitching') {
      // Phase 0..0.28 Gather/Leg Lift -> 0.28..0.60 Back-leg drive -> 0.60..0.80 Foot Strike & Separation -> 0.80..1.0 Block & Release
      const liftPhase = t < 0.34 ? Math.sin((t / 0.34) * Math.PI) : 0;
      const drivePhase = Math.max(0, Math.min(1, (t - 0.28) / 0.36));
      const releasePhase = Math.max(0, Math.min(1, (t - 0.6) / 0.35));

      rearFootX = 0.5 - dir * 0.18;
      leadFootX = 0.5 - dir * 0.08 + dir * 0.34 * drivePhase;
      leadFootLift = liftPhase * 0.16;

      hipCenterX = 0.5 - dir * 0.14 + dir * 0.22 * drivePhase + dir * 0.05 * releasePhase;
      hipCenterY = 0.54 + 0.06 * drivePhase - (faultLevel === 'leak' ? -0.05 * releasePhase : 0.02 * releasePhase);
      shoulderCenterY = hipCenterY - 0.21 + 0.05 * releasePhase;

      hipYaw = -dir * 0.35 * liftPhase + dir * 1.15 * Math.pow(Math.max(0, (t - 0.5) / 0.4), 0.8);
      const sepBonus = faultLevel === 'pro' ? 0.55 : faultLevel === 'good' ? 0.38 : 0.1;
      shoulderYaw =
        -dir * 0.45 * drivePhase +
        dir * 1.3 * Math.pow(Math.max(0, (t - (0.58 + sepBonus * 0.14)) / 0.3), 0.9);

      leadKneeBend =
        faultLevel === 'leak'
          ? 0.3 + 0.16 * releasePhase
          : Math.max(0.08, 0.26 - 0.16 * releasePhase);
      rearKneeBend = 0.24 + 0.14 * drivePhase;

      // Throwing hand drops into scap load then accelerates up and forward at release
      handsOffsetX = -dir * 0.14 * (1 - releasePhase) + dir * 0.19 * releasePhase;
      handsOffsetY = -0.14 * Math.sin(releasePhase * Math.PI * 0.85) - 0.02;
      handsOffsetZ = -0.12 + 0.24 * releasePhase;
    } else {
      // Catching (Receiving Stance -> Quick Exchange -> Directional Stride -> Block & Throw-Down)
      const crouchPhase = Math.max(0, 1 - t * 2.2);
      const exchangePhase = Math.max(0, Math.min(1, (t - 0.18) / 0.26));
      const stridePhase = Math.max(0, Math.min(1, (t - 0.38) / 0.3));
      const throwPhase = Math.max(0, Math.min(1, (t - 0.62) / 0.35));

      rearFootX = 0.5 - dir * 0.11;
      leadFootX = 0.5 + dir * (0.09 + 0.13 * stridePhase);
      leadFootLift = stridePhase > 0.05 && stridePhase < 0.7 ? 0.04 : 0;

      // Stay low during exchange! Leak = popping tall early
      const popUpPenalty = faultLevel === 'leak' ? -0.12 * exchangePhase : 0;
      hipCenterY = 0.67 - 0.07 * stridePhase - 0.03 * throwPhase + popUpPenalty;
      shoulderCenterY = hipCenterY - 0.19;
      hipCenterX = 0.5 - dir * 0.03 * crouchPhase + dir * 0.11 * stridePhase + dir * 0.04 * throwPhase;

      hipYaw = -dir * 0.2 * exchangePhase + dir * 1.05 * Math.pow(throwPhase, 0.8);
      const sepLag = faultLevel === 'pro' ? 0.45 : faultLevel === 'good' ? 0.32 : 0.1;
      shoulderYaw =
        -dir * 0.3 * exchangePhase +
        dir * 1.18 * Math.pow(Math.max(0, throwPhase - sepLag * 0.2) / (1 - sepLag * 0.2), 0.9);

      leadKneeBend = faultLevel === 'leak' ? 0.34 : 0.24 - 0.11 * throwPhase;
      rearKneeBend = 0.38 - 0.14 * stridePhase;

      // Quick compact exchange near ear -> rapid downhill release
      handsOffsetX = -dir * 0.07 * exchangePhase + dir * 0.18 * throwPhase;
      handsOffsetY = -0.09 * exchangePhase - 0.08 * Math.sin(throwPhase * Math.PI * 0.8);
      handsOffsetZ = 0.06 + 0.12 * throwPhase;
    }

    const lms2D: Landmark3D[] = new Array(33);
    const lms3D: Landmark3D[] = new Array(33);

    const halfHipW = 0.048;
    const halfShoulderW = 0.078;
    const rearHipX = hipCenterX - dir * halfHipW * Math.cos(hipYaw);
    const leadHipX = hipCenterX + dir * halfHipW * Math.cos(hipYaw);
    const rearHipZ = -halfHipW * Math.sin(hipYaw) * 1.8;
    const leadHipZ = halfHipW * Math.sin(hipYaw) * 1.8;

    const shoulderCenterX = hipCenterX + headShiftX * 0.65;
    const rearShX = shoulderCenterX - dir * halfShoulderW * Math.cos(shoulderYaw);
    const leadShX = shoulderCenterX + dir * halfShoulderW * Math.cos(shoulderYaw);
    const rearShZ = -halfShoulderW * Math.sin(shoulderYaw) * 2.1;
    const leadShZ = halfShoulderW * Math.sin(shoulderYaw) * 2.1;

    const headX = shoulderCenterX + headShiftX * 0.45;
    const headY = shoulderCenterY - 0.105;

    const rearAnkleY = 0.88;
    const leadAnkleY = 0.88 - leadFootLift;
    const rearKneeX = (rearHipX + rearFootX) / 2 + dir * rearKneeBend * 0.08;
    const rearKneeY = (hipCenterY + rearAnkleY) / 2 + rearKneeBend * 0.04;
    const leadKneeX = (leadHipX + leadFootX) / 2 + dir * leadKneeBend * 0.12;
    const leadKneeY = (hipCenterY + leadAnkleY) / 2 + leadKneeBend * 0.05;

    // Hands & elbows
    const rearWristX = shoulderCenterX + handsOffsetX;
    const rearWristY = shoulderCenterY + 0.04 + handsOffsetY;
    const leadWristX =
      mode === 'hitting' ? rearWristX + dir * 0.025 : shoulderCenterX + dir * 0.09 - handsOffsetX * 0.35;
    const leadWristY =
      mode === 'hitting' ? rearWristY + 0.015 : shoulderCenterY + 0.08 + Math.abs(handsOffsetY) * 0.3;

    const rearElbowX = (rearShX + rearWristX) / 2 - dir * 0.03;
    const rearElbowY = (shoulderCenterY + rearWristY) / 2 + 0.045;
    const leadElbowX = (leadShX + leadWristX) / 2 + dir * 0.03;
    const leadElbowY = (shoulderCenterY + leadWristY) / 2 + 0.045;

    // Map rear/lead to anatomical left/right based on handedness
    // For Right-handed (dir = 1): Left = Lead side, Right = Rear side
    const leftSide = dir === 1 ? 'lead' : 'rear';

    const setJoint = (idx: number, x: number, y: number, z: number) => {
      lms2D[idx] = makeLandmark(x, y, z);
      // World 3D coordinates in meters centered at hip midpoint (y-up inverted to MediaPipe y-down)
      lms3D[idx] = makeLandmark((x - 0.5) * 1.85, (y - 0.55) * 1.85, z * 1.6);
    };

    // Head/face (0..10)
    setJoint(0, headX, headY, 0.04);
    for (let k = 1; k <= 10; k++) {
      setJoint(k, headX + (k % 2 === 0 ? 0.012 : -0.012), headY + (k > 8 ? 0.025 : -0.01), 0.02);
    }

    // Shoulders (11=L, 12=R)
    setJoint(11, leftSide === 'lead' ? leadShX : rearShX, shoulderCenterY, leftSide === 'lead' ? leadShZ : rearShZ);
    setJoint(12, leftSide === 'lead' ? rearShX : leadShX, shoulderCenterY, leftSide === 'lead' ? rearShZ : leadShZ);

    // Elbows (13=L, 14=R)
    setJoint(13, leftSide === 'lead' ? leadElbowX : rearElbowX, leftSide === 'lead' ? leadElbowY : rearElbowY, leftSide === 'lead' ? leadShZ + 0.04 : rearShZ + 0.04);
    setJoint(14, leftSide === 'lead' ? rearElbowX : leadElbowX, leftSide === 'lead' ? rearElbowY : leadElbowY, leftSide === 'lead' ? rearShZ + 0.04 : leadShZ + 0.04);

    // Wrists (15=L, 16=R) & Hand points (17..22)
    const lWrX = leftSide === 'lead' ? leadWristX : rearWristX;
    const lWrY = leftSide === 'lead' ? leadWristY : rearWristY;
    const rWrX = leftSide === 'lead' ? rearWristX : leadWristX;
    const rWrY = leftSide === 'lead' ? rearWristY : leadWristY;
    setJoint(15, lWrX, lWrY, handsOffsetZ);
    setJoint(16, rWrX, rWrY, handsOffsetZ - 0.03);
    setJoint(17, lWrX, lWrY + 0.015, handsOffsetZ);
    setJoint(18, rWrX, rWrY + 0.015, handsOffsetZ - 0.03);
    setJoint(19, lWrX + dir * 0.018, lWrY, handsOffsetZ);
    setJoint(20, rWrX + dir * 0.018, rWrY, handsOffsetZ - 0.03);
    setJoint(21, lWrX, lWrY - 0.012, handsOffsetZ);
    setJoint(22, rWrX, rWrY - 0.012, handsOffsetZ - 0.03);

    // Hips (23=L, 24=R)
    setJoint(23, leftSide === 'lead' ? leadHipX : rearHipX, hipCenterY, leftSide === 'lead' ? leadHipZ : rearHipZ);
    setJoint(24, leftSide === 'lead' ? rearHipX : leadHipX, hipCenterY, leftSide === 'lead' ? rearHipZ : leadHipZ);

    // Knees (25=L, 26=R)
    setJoint(25, leftSide === 'lead' ? leadKneeX : rearKneeX, leftSide === 'lead' ? leadKneeY : rearKneeY, leftSide === 'lead' ? leadHipZ * 0.6 : rearHipZ * 0.6);
    setJoint(26, leftSide === 'lead' ? rearKneeX : leadKneeX, leftSide === 'lead' ? rearKneeY : leadKneeY, leftSide === 'lead' ? rearHipZ * 0.6 : leadHipZ * 0.6);

    // Ankles (27=L, 28=R), Heels (29=L, 30=R), Foot Index (31=L, 32=R)
    const lAnkX = leftSide === 'lead' ? leadFootX : rearFootX;
    const lAnkY = leftSide === 'lead' ? leadAnkleY : rearAnkleY;
    const rAnkX = leftSide === 'lead' ? rearFootX : leadFootX;
    const rAnkY = leftSide === 'lead' ? rearAnkleY : leadAnkleY;
    setJoint(27, lAnkX, lAnkY, 0);
    setJoint(28, rAnkX, rAnkY, 0);
    setJoint(29, lAnkX - dir * 0.016, lAnkY + 0.018, -0.02);
    setJoint(30, rAnkX - dir * 0.016, rAnkY + 0.018, -0.02);
    setJoint(31, lAnkX + dir * 0.032, lAnkY + 0.018, 0.04);
    setJoint(32, rAnkX + dir * 0.032, rAnkY + 0.018, 0.04);

    frames.push({ timeSec, landmarks2D: lms2D, landmarks3D: lms3D });
  }

  return frames;
}

export interface DemoSeedState {
  coaches: Record<string, CoachProfile>;
  credentials: Record<
    string,
    { email: string; password: string; uid: string; role: 'coach' | 'student'; coachId: string; studentId?: string }
  >;
  studentsByCoach: Record<string, StudentProfile[]>;
  videosByStudent: Record<string, VideoClip[]>;
  workoutsByStudent: Record<string, WorkoutPlan>;
  nutritionByStudent: Record<string, NutritionPlan>;
  progressByStudent: Record<string, ProgressPlan>;
  bodyCompByStudent?: Record<string, BodyCompPlan>;
  updatesByStudent: Record<string, CoachUpdate[]>;
  dailyQuotesByCoach: Record<string, Record<string, DailyQuote>>;
  proRefsByCoach: Record<string, ProReference[]>;
}

export function createInitialDemoState(): DemoSeedState {
  const today = formatLocalDateKey();
  const nowIso = new Date().toISOString();
  const coachId = 'coach-founder-1';

  const coach: CoachProfile = {
    coachId,
    ownerUid: 'uid-coach-1',
    email: 'JohnnyBaseball',
    displayName: 'Coach Johnny',
    academyName: 'DiamondIQ Performance Lab',
    subscriptionStatus: 'active',
    isFounder: true,
    defaultQuoteSendHour: 7,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
    createdAt: '2026-09-01T12:00:00.000Z',
  };

  const students: StudentProfile[] = [
    {
      id: 'stu-marcus',
      coachId,
      userUid: 'uid-stu-marcus',
      email: 'marcus@diamondiq.app',
      name: 'Marcus Rivera',
      age: 16,
      gradYear: 2028,
      position: 'SS / 3B',
      bats: 'R',
      throws: 'R',
      height: '5\'11"',
      weightLbs: 174,
      goals: 'Hit 92+ MPH exit velo and lock in front-side brace on outer-half fastballs.',
      latestPowerScore: 78,
      latestPowerTier: 'yellow',
      unreadUploads: 1,
      pushEnabled: true,
      fcmTokens: [],
      timezone: coach.timezone,
      updatedAt: nowIso,
    },
    {
      id: 'stu-caleb',
      coachId,
      userUid: 'uid-stu-caleb',
      email: 'caleb@diamondiq.app',
      name: 'Caleb Vance',
      age: 17,
      gradYear: 2027,
      position: 'RHP',
      bats: 'R',
      throws: 'R',
      height: '6\'2"',
      weightLbs: 192,
      goals: 'Sit 88–90 MPH cleanly with stronger hip-shoulder separation and zero arm drag.',
      latestPowerScore: 86,
      latestPowerTier: 'green',
      unreadUploads: 0,
      pushEnabled: true,
      fcmTokens: [],
      timezone: coach.timezone,
      updatedAt: nowIso,
    },
    {
      id: 'stu-devon',
      coachId,
      userUid: 'uid-stu-devon',
      email: 'devon@diamondiq.app',
      name: 'Devon Cruz',
      age: 15,
      gradYear: 2029,
      position: 'C',
      bats: 'R',
      throws: 'R',
      height: '5\'10"',
      weightLbs: 178,
      goals: 'Drop pop-time below 1.98s by staying low through the right-foot exchange.',
      latestPowerScore: 61,
      latestPowerTier: 'orange',
      unreadUploads: 1,
      pushEnabled: false,
      fcmTokens: [],
      timezone: coach.timezone,
      updatedAt: nowIso,
    },
  ];

  const marcusFrames = generatePoseSequence('hitting', 'R', { faultLevel: 'leak' });
  const calebFrames = generatePoseSequence('pitching', 'R', { faultLevel: 'good' });
  const devonFrames = generatePoseSequence('catching', 'R', { faultLevel: 'good' });

  const videosByStudent: Record<string, VideoClip[]> = {
    'stu-marcus': [
      {
        id: 'vid-marcus-1',
        studentId: 'stu-marcus',
        mode: 'hitting',
        title: 'Cage Live BP — Front-Side Leak Check',
        source: 'sample',
        handedness: 'R',
        cameraAngle: 'side',
        videoUrl: 'sample://hitting-marcus',
        durationSec: 1.8,
        trimStartSec: 0,
        trimEndSec: 1.8,
        syncFrameSec: 0.9,
        poseFrames: marcusFrames,
        markups: [],
        breakdowns: [],
        coachNotes: 'Good coil into back hip; notice slight front-knee give at launch costing ~4 MPH exit velo.',
        createdAt: nowIso,
        reviewedByCoach: false,
      },
    ],
    'stu-caleb': [
      {
        id: 'vid-caleb-1',
        studentId: 'stu-caleb',
        mode: 'pitching',
        title: 'Bullpen Fastball — Mound Drive & Block',
        source: 'sample',
        handedness: 'R',
        cameraAngle: 'side',
        videoUrl: 'sample://pitching-caleb',
        durationSec: 1.8,
        trimStartSec: 0,
        trimEndSec: 1.8,
        syncFrameSec: 1.1,
        poseFrames: calebFrames,
        markups: [],
        breakdowns: [],
        coachNotes: 'Clean slope ride and lead-leg block. Keep glove side firm through release.',
        createdAt: nowIso,
        reviewedByCoach: true,
      },
    ],
    'stu-devon': [
      {
        id: 'vid-devon-1',
        studentId: 'stu-devon',
        mode: 'catching',
        title: 'Throw-Down to 2B — Exchange & Footwork',
        source: 'sample',
        handedness: 'R',
        cameraAngle: 'side',
        videoUrl: 'sample://catching-devon',
        durationSec: 1.8,
        trimStartSec: 0,
        trimEndSec: 1.8,
        syncFrameSec: 0.85,
        poseFrames: devonFrames,
        markups: [],
        breakdowns: [],
        coachNotes: 'Quick glove-to-ear exchange! Keep hips low over the plate to shave 0.08s off pop-time.',
        createdAt: nowIso,
        reviewedByCoach: false,
      },
    ],
  };

  const workoutsByStudent: Record<string, WorkoutPlan> = {
    'stu-marcus': {
      studentId: 'stu-marcus',
      title: 'Off-Season Rotational Power & Lower-Half Block',
      updatedAt: nowIso,
      days: [
        {
          id: 'day-1',
          dayLabel: 'Monday / Thursday',
          focus: 'Lower-Half Force & Front-Side Brace',
          exercises: [
            {
              id: 'ex-1',
              name: 'Trap Bar Deadlift',
              category: 'strength',
              sets: 4,
              reps: '5',
              loadNote: 'RPE 8 · 225 lbs',
              cue: 'Drive through midfoot, lock hips forcefully at top.',
              completedDates: [today],
            },
            {
              id: 'ex-2',
              name: 'Split-Stance Front-Leg Isometric Hold',
              category: 'strength',
              sets: 3,
              reps: '20s / side',
              loadNote: 'Bodyweight + 25 lb DB',
              cue: 'Zero front-knee wobble—mimic firm contact brace.',
              completedDates: [today],
            },
            {
              id: 'ex-3',
              name: 'Rotational Med-Ball Scoop Toss',
              category: 'quickness',
              sets: 4,
              reps: '6 / side',
              loadNote: '8 lb Med Ball · Max Intent',
              cue: 'Fire rear hip first while keeping chest closed for 0.1s.',
              completedDates: [],
            },
          ],
        },
        {
          id: 'day-2',
          dayLabel: 'Tuesday / Friday',
          focus: 'Explosive Quickness & Upper Durability',
          exercises: [
            {
              id: 'ex-4',
              name: '10-Yard Lateral Start Sprints',
              category: 'quickness',
              sets: 5,
              reps: '10 yd',
              loadNote: 'Full 90s rest',
              cue: 'Stay low out of athletic crossover step.',
              completedDates: [today],
            },
            {
              id: 'ex-5',
              name: 'Landmine Rotational Press',
              category: 'strength',
              sets: 3,
              reps: '8 / side',
              loadNote: '45 lb plate',
              cue: 'Punch through with hips leading the shoulder.',
              completedDates: [],
            },
          ],
        },
      ],
    },
    'stu-caleb': {
      studentId: 'stu-caleb',
      title: 'Pitcher Velocity & Arm-Care Durability',
      updatedAt: nowIso,
      days: [
        {
          id: 'day-c1',
          dayLabel: 'Monday / Thursday',
          focus: 'Lower-Half Drive & Deceleration',
          exercises: [
            {
              id: 'ex-c1',
              name: 'Rear-Foot Elevated Split Squat',
              category: 'strength',
              sets: 4,
              reps: '6 / leg',
              loadNote: '50 lb DBs',
              cue: 'Control descent, explode through lead heel.',
              completedDates: [today],
            },
            {
              id: 'ex-c2',
              name: 'J-Band & Weighted Ball Reverse Throws',
              category: 'arm_care',
              sets: 3,
              reps: '12',
              loadNote: '1 lb Plyo Ball',
              cue: 'Decelerate cleanly behind shoulder plane.',
              completedDates: [today],
            },
          ],
        },
      ],
    },
    'stu-devon': {
      studentId: 'stu-devon',
      title: 'Catcher Pop-Time Quickness & Hip Mobility',
      updatedAt: nowIso,
      days: [
        {
          id: 'day-d1',
          dayLabel: 'Monday / Wednesday / Friday',
          focus: 'Explosive Crouch Power & Quick Feet',
          exercises: [
            {
              id: 'ex-d1',
              name: 'Goblet Squat to Box Jump',
              category: 'quickness',
              sets: 4,
              reps: '5',
              loadNote: '40 lb KB → 24" Box',
              cue: 'Explode low-to-forward, not straight up.',
              completedDates: [today],
            },
            {
              id: 'ex-d2',
              name: '90/90 Hip Internal Rotation Mobility',
              category: 'mobility',
              sets: 3,
              reps: '10 / side',
              loadNote: 'Controlled tempo',
              cue: 'Keep torso tall while opening hip capsule.',
              completedDates: [],
            },
          ],
        },
      ],
    },
  };

  const nutritionByStudent: Record<string, NutritionPlan> = {
    'stu-marcus': {
      studentId: 'stu-marcus',
      updatedAt: nowIso,
      targets: { calories: 3100, proteinG: 175, carbsG: 390, hydrationOz: 110 },
      coachNotes: 'Hit 35g protein within 45 min after lifting and sip electrolytes during cage work.',
      meals: [
        {
          id: 'meal-1',
          timing: '7:00 AM · Breakfast',
          title: 'High-Protein Morning Base',
          items: ['3 whole eggs + 2 egg whites', '1 cup oatmeal with berries & honey', '20 oz water'],
          notes: 'Never skip morning carbs before school.',
        },
        {
          id: 'meal-2',
          timing: '2:45 PM · Pre-Cage Fuel',
          title: 'Fast Energy Snack',
          items: ['Turkey & avocado wrap', 'Banana', '16 oz electrolyte mix'],
          notes: 'Eat 45–60 minutes before hitting.',
        },
        {
          id: 'meal-3',
          timing: '6:15 PM · Post-Lift Dinner',
          title: 'Recovery Plate',
          items: ['8 oz grilled chicken or salmon', '1.5 cups jasmine rice', 'Roasted broccoli', '24 oz water'],
          notes: 'Supports lean mass & explosive strength.',
        },
      ],
      dailyCheckoffs: { [today]: ['meal-1', 'meal-2'] },
    },
    'stu-caleb': {
      studentId: 'stu-caleb',
      updatedAt: nowIso,
      targets: { calories: 3400, proteinG: 195, carbsG: 430, hydrationOz: 128 },
      coachNotes: 'Extra carbs on bullpen days + tart cherry juice at night for arm recovery.',
      meals: [
        {
          id: 'meal-c1',
          timing: 'Morning',
          title: 'Pitcher Fuel Breakfast',
          items: ['Greek yogurt bowl with granola', '3 eggs', '24 oz water'],
          notes: 'Start hydrating immediately on waking.',
        },
        {
          id: 'meal-c2',
          timing: 'Post-Bullpen',
          title: 'Recovery Shake & Meal',
          items: ['Whey protein + banana + oats smoothie', 'Steak & sweet potato dinner'],
          notes: 'Hit protein target for tissue repair.',
        },
      ],
      dailyCheckoffs: { [today]: ['meal-c1'] },
    },
    'stu-devon': {
      studentId: 'stu-devon',
      updatedAt: nowIso,
      targets: { calories: 3000, proteinG: 170, carbsG: 375, hydrationOz: 120 },
      coachNotes: 'Catchers burn huge leg stamina—prioritize sodium + hydration before doubleheaders.',
      meals: [
        {
          id: 'meal-d1',
          timing: 'Morning',
          title: 'Catcher Stamina Breakfast',
          items: ['Whole-grain bagel with peanut butter', '3 scrambled eggs', '20 oz water'],
          notes: 'Steady energy through practice.',
        },
        {
          id: 'meal-d2',
          timing: 'Game Day / Post-Practice',
          title: 'Electrolyte & Lean Recovery',
          items: ['Grilled chicken bowl with rice & black beans', '32 oz electrolyte drink'],
          notes: 'Prevents late-inning leg cramping.',
        },
      ],
      dailyCheckoffs: { [today]: ['meal-d1'] },
    },
  };

  const progressByStudent: Record<string, ProgressPlan> = {
    'stu-marcus': {
      studentId: 'stu-marcus',
      updatedAt: nowIso,
      baseline: {
        exitVelo: 84.5,
        maxMph: 81.0,
        quicknessScore: 72,
        powerTransferScore: 71,
        recordedAt: '2026-10-15',
      },
      metricHistory: [
        { id: 'm1', date: '2026-10-15', exitVelo: 84.5, maxMph: 81.0, quicknessScore: 72, powerTransferScore: 71, source: 'baseline', note: 'Initial evaluation' },
        { id: 'm2', date: '2026-11-05', exitVelo: 86.2, maxMph: 82.0, quicknessScore: 75, powerTransferScore: 75, source: 'coach_log', note: 'Hip coil drill progress' },
        { id: 'm3', date: '2026-11-28', exitVelo: 87.8, maxMph: 82.5, quicknessScore: 78, powerTransferScore: 78, source: 'deep_analysis', note: 'Improved separation' },
        { id: 'm4', date: today, exitVelo: 89.1, maxMph: 83.2, quicknessScore: 80, powerTransferScore: 81, source: 'coach_log', note: 'New PR in live BP' },
      ],
      currentGoal: {
        id: 'goal-marcus-t1',
        tierNumber: 1,
        title: 'Tier 1: 90+ MPH Exit Velo Foundation',
        targetSummary: 'Hit 4 incremental thresholds to unlock Tier 2 Power Phase',
        thresholds: [
          {
            id: 'th-m-str',
            label: 'Strength Threshold',
            category: 'strength',
            currentValue: 2,
            targetValue: 3,
            unit: 'lift checks',
            completed: false,
          },
          {
            id: 'th-m-qck',
            label: 'Quickness Threshold',
            category: 'quickness',
            currentValue: 1,
            targetValue: 2,
            unit: 'explosive checks',
            completed: false,
          },
          {
            id: 'th-m-nut',
            label: 'Nutrition & Strength Threshold',
            category: 'nutrition_strength',
            currentValue: 2,
            targetValue: 3,
            unit: 'daily fuel checks',
            completed: false,
          },
          {
            id: 'th-m-pwr',
            label: 'Power Transfer Threshold',
            category: 'power_transfer',
            currentValue: 81,
            targetValue: 85,
            unit: '% efficiency',
            completed: false,
          },
        ],
      },
      completedGoals: [],
    },
    'stu-caleb': {
      studentId: 'stu-caleb',
      updatedAt: nowIso,
      baseline: {
        maxMph: 83.5,
        quicknessScore: 76,
        powerTransferScore: 79,
        recordedAt: '2026-10-10',
      },
      metricHistory: [
        { id: 'mc1', date: '2026-10-10', maxMph: 83.5, quicknessScore: 76, powerTransferScore: 79, source: 'baseline' },
        { id: 'mc2', date: '2026-11-12', maxMph: 85.4, quicknessScore: 79, powerTransferScore: 83, source: 'coach_log' },
        { id: 'mc3', date: today, maxMph: 87.2, quicknessScore: 82, powerTransferScore: 86, source: 'deep_analysis' },
      ],
      currentGoal: {
        id: 'goal-caleb-t1',
        tierNumber: 1,
        title: 'Tier 1: 88+ MPH Mound Efficiency',
        targetSummary: 'Lock in lower-half drive & arm care consistency',
        thresholds: [
          { id: 'th-c-str', label: 'Strength Threshold', category: 'strength', currentValue: 1, targetValue: 2, unit: 'lift checks', completed: false },
          { id: 'th-c-nut', label: 'Nutrition & Strength Threshold', category: 'nutrition_strength', currentValue: 1, targetValue: 2, unit: 'daily fuel checks', completed: false },
          { id: 'th-c-pwr', label: 'Power Transfer Threshold', category: 'power_transfer', currentValue: 86, targetValue: 85, unit: '% efficiency', completed: true, completedAt: today },
          { id: 'th-c-vel', label: 'Velocity Step (+4 MPH)', category: 'metric_checkpoint', currentValue: 87.2, targetValue: 87.5, unit: 'MPH', completed: false },
        ],
      },
      completedGoals: [],
    },
    'stu-devon': {
      studentId: 'stu-devon',
      updatedAt: nowIso,
      baseline: {
        popTimeSec: 2.16,
        exitVelo: 80.0,
        maxMph: 76.5,
        quicknessScore: 70,
        powerTransferScore: 61,
        recordedAt: '2026-10-18',
      },
      metricHistory: [
        { id: 'md1', date: '2026-10-18', popTimeSec: 2.16, exitVelo: 80.0, maxMph: 76.5, powerTransferScore: 61, source: 'baseline' },
        { id: 'md2', date: '2026-11-20', popTimeSec: 2.08, exitVelo: 81.8, maxMph: 78.0, powerTransferScore: 68, source: 'coach_log' },
        { id: 'md3', date: today, popTimeSec: 2.02, exitVelo: 83.0, maxMph: 79.1, powerTransferScore: 74, source: 'coach_log' },
      ],
      currentGoal: {
        id: 'goal-devon-t1',
        tierNumber: 1,
        title: 'Tier 1: Sub-2.00s Pop-Time Foundation',
        targetSummary: 'Master low exchange + explosive footwork thresholds',
        thresholds: [
          { id: 'th-d-qck', label: 'Quickness Threshold', category: 'quickness', currentValue: 1, targetValue: 1, unit: 'explosive checks', completed: true, completedAt: today },
          { id: 'th-d-pop', label: 'Pop-Time Threshold (<= 2.00s)', category: 'metric_checkpoint', currentValue: 2.02, targetValue: 2.0, unit: 'sec', lowerIsBetter: true, completed: false },
          { id: 'th-d-nut', label: 'Nutrition & Strength Threshold', category: 'nutrition_strength', currentValue: 1, targetValue: 2, unit: 'daily fuel checks', completed: false },
          { id: 'th-d-pwr', label: 'Power Transfer Threshold', category: 'power_transfer', currentValue: 74, targetValue: 80, unit: '% efficiency', completed: false },
        ],
      },
      completedGoals: [],
    },
  };

  const updatesByStudent: Record<string, CoachUpdate[]> = {
    'stu-marcus': [
      {
        id: 'upd-1',
        studentId: 'stu-marcus',
        authorId: coach.ownerUid,
        authorRole: 'coach',
        authorName: coach.displayName,
        message: 'Uploaded your Deep Analysis hologram from yesterday’s BP. Check the yellow/orange marker on your front knee—hit the split-stance holds today!',
        category: 'video_breakdown',
        linkedVideoId: 'vid-marcus-1',
        createdAt: nowIso,
        readByStudent: false,
      },
      {
        id: 'upd-2',
        studentId: 'stu-marcus',
        authorId: coach.ownerUid,
        authorRole: 'coach',
        authorName: coach.displayName,
        message: 'Great job hitting 89.1 MPH exit velo—you are one lifting check-off and one fuel day away from filling two more slices on your Progress pie!',
        category: 'daily_note',
        createdAt: nowIso,
        readByStudent: true,
      },
    ],
    'stu-caleb': [
      {
        id: 'upd-c1',
        studentId: 'stu-caleb',
        authorId: coach.ownerUid,
        authorRole: 'coach',
        authorName: coach.displayName,
        message: 'Power Transfer hit 86% (Green) on your latest bullpen! Stay locked into recovery nutrition tonight.',
        category: 'milestone',
        linkedVideoId: 'vid-caleb-1',
        createdAt: nowIso,
        readByStudent: false,
      },
    ],
    'stu-devon': [
      {
        id: 'upd-d1',
        studentId: 'stu-devon',
        authorId: coach.ownerUid,
        authorRole: 'coach',
        authorName: coach.displayName,
        message: 'Pop-time dropped from 2.16s baseline to 2.02s! Keep your hips low through right-foot replace and sub-2.00s is yours this week.',
        category: 'daily_note',
        linkedVideoId: 'vid-devon-1',
        createdAt: nowIso,
        readByStudent: false,
      },
    ],
  };

  const bodyCompByStudent: Record<string, BodyCompPlan> = {
    'stu-marcus': {
      studentId: 'stu-marcus',
      height: '5\'11"',
      weightLbs: 174,
      bodyFatPct: 12.5,
      updatedAt: nowIso,
      maxLifts: {
        backSquatLbs: 265,
        trapBarDeadliftLbs: 315,
        benchPressLbs: 175,
        bentOverRowLbs: 155,
        overheadPressLbs: 76,
        rotationalPowerLbs: 72,
        gripLbs: 118,
        calfRaiseLbs: 190,
      },
    },
    'stu-caleb': {
      studentId: 'stu-caleb',
      height: '6\'2"',
      weightLbs: 192,
      bodyFatPct: 11.8,
      updatedAt: nowIso,
      maxLifts: {
        backSquatLbs: 295,
        trapBarDeadliftLbs: 365,
        benchPressLbs: 205,
        bentOverRowLbs: 195,
        overheadPressLbs: 125,
        rotationalPowerLbs: 80,
        gripLbs: 132,
        calfRaiseLbs: 235,
      },
    },
    'stu-devon': {
      studentId: 'stu-devon',
      height: '5\'10"',
      weightLbs: 178,
      bodyFatPct: 14.0,
      updatedAt: nowIso,
      maxLifts: {
        backSquatLbs: 270,
        trapBarDeadliftLbs: 300,
        benchPressLbs: 150,
        bentOverRowLbs: 135,
        overheadPressLbs: 95,
        rotationalPowerLbs: 52,
        gripLbs: 122,
        calfRaiseLbs: 255,
      },
    },
  };

  return {
    coaches: { [coachId]: coach },
    credentials: {
      johnnybaseball: {
        email: 'JohnnyBaseball',
        password: ['Car', 'Jack', '1234'].join(''),
        uid: coach.ownerUid,
        role: 'coach',
        coachId,
      },
      'coach@diamondiq.app': {
        email: 'coach@diamondiq.app',
        password: ['coach', '123'].join(''),
        uid: coach.ownerUid,
        role: 'coach',
        coachId,
      },
      'marcus@diamondiq.app': {
        email: 'marcus@diamondiq.app',
        password: 'marcus123',
        uid: 'uid-stu-marcus',
        role: 'student',
        coachId,
        studentId: 'stu-marcus',
      },
      'caleb@diamondiq.app': {
        email: 'caleb@diamondiq.app',
        password: 'caleb123',
        uid: 'uid-stu-caleb',
        role: 'student',
        coachId,
        studentId: 'stu-caleb',
      },
      'devon@diamondiq.app': {
        email: 'devon@diamondiq.app',
        password: 'devon123',
        uid: 'uid-stu-devon',
        role: 'student',
        coachId,
        studentId: 'stu-devon',
      },
    },
    studentsByCoach: { [coachId]: students },
    videosByStudent,
    workoutsByStudent,
    nutritionByStudent,
    progressByStudent,
    bodyCompByStudent,
    updatesByStudent,
    dailyQuotesByCoach: { [coachId]: {} },
    proRefsByCoach: { [coachId]: [] },
  };
}
