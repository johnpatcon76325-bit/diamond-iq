export type MechanicMode = 'hitting' | 'pitching' | 'catching';
export type PowerTier = 'green' | 'yellow' | 'orange' | 'red';
export type CameraAngle = 'side' | 'front' | 'behind';
export type Handedness = 'R' | 'L';
export type UserRole = 'coach' | 'student';
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled';

export interface CoachProfile {
  coachId: string;
  ownerUid: string;
  email: string;
  displayName: string;
  academyName: string;
  subscriptionStatus: SubscriptionStatus;
  isFounder: boolean;
  defaultQuoteSendHour: number; // 0-23 local hour (default 7 = 7:00 AM)
  timezone: string;
  createdAt: string;
}

export interface StudentProfile {
  id: string;
  coachId: string;
  userUid: string;
  email: string;
  name: string;
  photoUrl?: string;
  age: number;
  gradYear: number;
  position: string;
  bats: Handedness;
  throws: Handedness;
  height: string;
  weightLbs: number;
  goals: string;
  latestPowerScore: number;
  latestPowerTier: PowerTier;
  unreadUploads: number;
  pushEnabled: boolean;
  fcmTokens: string[];
  timezone: string;
  updatedAt: string;
}

export interface ProvisionedCredentials {
  studentId: string;
  name: string;
  email: string;
  password: string;
  appUrl: string;
}

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface PoseFrame {
  timeSec: number;
  landmarks2D: Landmark3D[];
  landmarks3D: Landmark3D[];
  videoAspect?: number;
}

export interface WeightLoadPoint {
  timeSec: number;
  rearPct: number;
  frontPct: number;
  comX: number;
  transferVelocity: number;
  confidence: 'high' | 'medium' | 'low';
}

export type JointZoneId = 'rearHip' | 'pelvisCore' | 'frontKnee' | 'shoulders' | 'handsArm';

export interface JointDiagnostic {
  zone: JointZoneId;
  label: string;
  score: number;
  tier: PowerTier;
  summary: string;
  cue: string;
}

export interface PhaseMarker {
  id: string;
  label: string;
  timeSec: number;
  score: number;
  tier: PowerTier;
}

export interface BiomechanicsReport {
  mode: MechanicMode;
  handedness: Handedness;
  cameraAngle: CameraAngle;
  overallScore: number;
  overallTier: PowerTier;
  peakRearLoadPct: number;
  contactFrontLoadPct: number;
  hipShoulderSeparationDeg: number;
  syncFrameSec: number;
  confidence: 'high' | 'medium' | 'low';
  trackingQualityPct?: number;
  trackingWarning?: string;
  weightTimeline: WeightLoadPoint[];
  perFrameJointTiers: Record<JointZoneId, PowerTier>[];
  phases: PhaseMarker[];
  jointDiagnostics: JointDiagnostic[];
  priorityFix: string;
  proHighlights: string[];
  studentImprovements: string[];
  analyzedAt: string;
}

export type MarkupTool = 'pen' | 'arrow' | 'line' | 'angle' | 'circle' | 'rect';

export interface MarkupPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  pressure?: number;
}

export interface MarkupStroke {
  id: string;
  tool: MarkupTool;
  color: string;
  width: number;
  points: MarkupPoint[];
  startTimeSec: number;
  endTimeSec: number;
}

export interface BreakdownEvent {
  elapsedMs: number;
  videoTimeSec: number;
  playbackRate: number;
  activeTab: 'video' | 'deep-analysis';
  strokeAdded?: MarkupStroke;
  strokesCleared?: boolean;
}

export interface VoiceoverBreakdown {
  id: string;
  title: string;
  audioUrl: string; // blob/IndexedDB key or Firebase Storage URL (universal WAV/AAC)
  durationMs: number;
  events: BreakdownEvent[];
  createdAt: string;
}

export interface VideoClip {
  id: string;
  studentId: string;
  mode: MechanicMode;
  title: string;
  source: 'live_coach' | 'student_upload' | 'sample';
  handedness: Handedness;
  cameraAngle: CameraAngle;
  videoUrl: string; // IndexedDB key, Storage URL, or 'sample://...'
  poseBlobUrl?: string; // Offloaded pose JSON blob URL (keeps Firestore/localStorage small)
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  syncFrameSec: number;
  poseFrames: PoseFrame[];
  report?: BiomechanicsReport;
  markups: MarkupStroke[];
  breakdowns: VoiceoverBreakdown[];
  coachNotes: string;
  createdAt: string;
  reviewedByCoach: boolean;
}

export type WorkoutCategory =
  | 'strength'
  | 'quickness'
  | 'vision_reflex'
  | 'nature_recovery'
  | 'arm_care'
  | 'mobility';

export type TrainingMethodology =
  | 'American'
  | 'Russian'
  | 'Japanese'
  | 'Turkish'
  | 'Vision/Reflex'
  | 'Nature/Recovery'
  | 'Custom';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type WorkoutDayTheme =
  | 'strength'
  | 'explosive'
  | 'vision_reflex'
  | 'global_flow'
  | 'nature'
  | 'game_speed'
  | 'recovery';

export interface WorkoutExercise {
  id: string;
  name: string;
  category: WorkoutCategory;
  methodology?: TrainingMethodology;
  sets: number;
  reps: string;
  loadNote: string;
  cue: string;
  completedDates: string[]; // YYYY-MM-DD
}

export interface WorkoutDay {
  id: string;
  weekday?: WeekdayKey;
  dayLabel: string;
  focus: string;
  theme?: WorkoutDayTheme;
  coachNote?: string;
  exercises: WorkoutExercise[];
}

export interface WorkoutPlan {
  studentId: string;
  title: string;
  updatedAt: string;
  days: WorkoutDay[];
}

export interface NutritionMeal {
  id: string;
  timing: string;
  title: string;
  items: string[];
  notes: string;
}

export interface NutritionPlan {
  studentId: string;
  updatedAt: string;
  targets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    hydrationOz: number;
  };
  coachNotes: string;
  meals: NutritionMeal[];
  dailyCheckoffs: Record<string, string[]>; // dateKey -> completed meal/habit IDs
}

export interface BaselineMetrics {
  maxMph?: number;
  exitVelo?: number;
  popTimeSec?: number;
  quicknessScore?: number; // 0-100 composite or 60-yd/explosiveness index
  powerTransferScore?: number;
  recordedAt: string;
}

export interface MetricReading {
  id: string;
  date: string; // YYYY-MM-DD
  maxMph?: number;
  exitVelo?: number;
  popTimeSec?: number;
  quicknessScore?: number;
  powerTransferScore?: number;
  source: 'baseline' | 'coach_log' | 'deep_analysis';
  note?: string;
}

export type ThresholdCategory =
  | 'strength'
  | 'quickness'
  | 'nutrition_strength'
  | 'power_transfer'
  | 'metric_checkpoint';

export interface MilestoneThreshold {
  id: string;
  label: string;
  category: ThresholdCategory;
  currentValue: number;
  targetValue: number;
  unit: string;
  lowerIsBetter?: boolean;
  completed: boolean;
  completedAt?: string;
}

export interface ProgressGoalTier {
  id: string;
  tierNumber: number;
  title: string;
  targetSummary: string;
  baselineOffsets?: { strength: number; quickness: number; nutrition: number };
  thresholds: MilestoneThreshold[];
  completedAt?: string;
}

export interface ProgressPlan {
  studentId: string;
  baseline: BaselineMetrics;
  metricHistory: MetricReading[];
  currentGoal: ProgressGoalTier;
  completedGoals: ProgressGoalTier[];
  updatedAt: string;
}

export type MuscleGroupId =
  | 'shoulders'
  | 'chest'
  | 'upperBack'
  | 'coreObliques'
  | 'forearmsGrip'
  | 'quads'
  | 'glutesHamstrings'
  | 'calves';

export interface MaxLiftInputs {
  backSquatLbs: number;
  trapBarDeadliftLbs: number;
  benchPressLbs: number;
  bentOverRowLbs: number;
  overheadPressLbs: number;
  rotationalPowerLbs: number;
  gripLbs: number;
  calfRaiseLbs: number;
}

export interface BodyCompPlan {
  studentId: string;
  height: string;
  weightLbs: number;
  bodyFatPct?: number;
  maxLifts: MaxLiftInputs;
  coachNotes?: string;
  updatedAt: string;
}

export interface MuscleStrengthRating {
  id: MuscleGroupId;
  label: string;
  liftLabel: string;
  currentLbs: number;
  comparableAvgLbs: number;
  ratioPct: number;
  gapLbs: number; // positive = lbs below comparable average; <= 0 = at or above average
  tier: PowerTier;
  baseballImpact: string;
  recommendedExercises: string[];
}

export interface BodyCompositionReport {
  heightInches: number;
  weightLbs: number;
  bmi: number;
  frameLabel: string;
  overallStrengthScore: number;
  overallTier: PowerTier;
  muscles: MuscleStrengthRating[];
  priorityWeaknesses: MuscleStrengthRating[];
  strongestGroups: MuscleStrengthRating[];
}

export interface CoachUpdate {
  id: string;
  studentId: string;
  authorId: string;
  authorRole: UserRole;
  authorName: string;
  message: string;
  category: 'daily_note' | 'video_breakdown' | 'plan_update' | 'milestone';
  linkedVideoId?: string;
  createdAt: string;
  readByStudent: boolean;
}

export interface DailyQuote {
  dateKey: string; // YYYY-MM-DD
  text: string;
  author: string;
  customByCoach: boolean;
  updatedAt: string;
}

export interface ProReference {
  id: string;
  coachId?: string;
  name: string;
  subtitle: string;
  mode: MechanicMode;
  handedness: Handedness;
  isBuiltIn: boolean;
  videoUrl?: string;
  poseBlobUrl?: string;
  syncFrameSec: number;
  poseFrames: PoseFrame[];
  benchmarkMetrics: {
    peakRearLoadPct: number;
    contactFrontLoadPct: number;
    hipShoulderSeparationDeg: number;
    targetPowerScore: number;
  };
  keyPoints: string[];
}

export interface AuthSession {
  uid: string;
  email: string;
  role: UserRole;
  coachId: string;
  studentId?: string;
  displayName: string;
  isDemoMode: boolean;
}
