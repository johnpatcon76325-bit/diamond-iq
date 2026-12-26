import type {
  AuthSession,
  BodyCompPlan,
  CoachProfile,
  CoachUpdate,
  DailyQuote,
  Handedness,
  NutritionPlan,
  ProReference,
  ProgressPlan,
  ProvisionedCredentials,
  StudentProfile,
  SubscriptionStatus,
  UserRole,
  VideoClip,
  WorkoutPlan,
} from '../types/domain';
import { isFirebaseConfigured } from './firebaseClient';
import { LocalDemoService } from './localDemoService';
import { FirebaseService } from './firebaseService';

export interface RegisterCoachInput {
  displayName: string;
  academyName: string;
  email: string;
  password: string;
  pricePlan?: 'monthly' | 'annual';
  subscriptionStatus?: SubscriptionStatus;
}

export interface ProvisionStudentInput {
  name: string;
  email: string;
  password: string;
  position: string;
  bats: Handedness;
  throws: Handedness;
  age: number;
  gradYear: number;
  height?: string;
  weightLbs?: number;
  goals?: string;
  baselineMaxMph?: number;
  baselineExitVelo?: number;
  baselinePopTimeSec?: number;
}

export interface DataService {
  readonly isDemoMode: boolean;

  getSession(): Promise<AuthSession | null>;
  signIn(email: string, password: string): Promise<AuthSession>;
  signOut(): Promise<void>;
  registerCoach(input: RegisterCoachInput): Promise<{ session: AuthSession; coach: CoachProfile }>;
  switchDemoRole?(role: UserRole, studentId?: string): Promise<AuthSession>;

  getCoachProfile(coachId?: string): Promise<CoachProfile | null>;
  updateCoachProfile(patch: Partial<CoachProfile>): Promise<CoachProfile>;

  listStudents(): Promise<StudentProfile[]>;
  getStudent(studentId: string): Promise<StudentProfile | null>;
  provisionStudent(
    input: ProvisionStudentInput
  ): Promise<{ student: StudentProfile; credentials: ProvisionedCredentials }>;
  updateStudentProfile(studentId: string, patch: Partial<StudentProfile>): Promise<StudentProfile>;
  updateStudentPassword(newPassword: string): Promise<void>;

  listVideos(studentId: string): Promise<VideoClip[]>;
  saveVideo(studentId: string, clip: VideoClip, mediaBlob?: Blob): Promise<VideoClip>;
  deleteVideo(studentId: string, videoId: string): Promise<void>;
  saveAudioBlob(studentId: string, key: string, blob: Blob): Promise<string>;
  getMediaUrl(keyOrUrl: string): Promise<string>;

  getWorkoutPlan(studentId: string): Promise<WorkoutPlan>;
  saveWorkoutPlan(plan: WorkoutPlan): Promise<WorkoutPlan>;

  getNutritionPlan(studentId: string): Promise<NutritionPlan>;
  saveNutritionPlan(plan: NutritionPlan): Promise<NutritionPlan>;
  updateNutritionCheckoffs(studentId: string, dailyCheckoffs: Record<string, string[]>): Promise<NutritionPlan>;

  getProgressPlan(studentId: string): Promise<ProgressPlan>;
  saveProgressPlan(plan: ProgressPlan): Promise<ProgressPlan>;

  getBodyCompPlan(studentId: string): Promise<BodyCompPlan>;
  saveBodyCompPlan(plan: BodyCompPlan): Promise<BodyCompPlan>;

  listUpdates(studentId: string): Promise<CoachUpdate[]>;
  postUpdate(update: Omit<CoachUpdate, 'id' | 'createdAt'>): Promise<CoachUpdate>;
  markUpdatesRead(studentId: string): Promise<void>;

  listProReferences(): Promise<ProReference[]>;
  saveProReference(ref: ProReference, mediaBlob?: Blob): Promise<ProReference>;
  deleteProReference(refId: string): Promise<void>;

  getDailyQuotes(coachId?: string): Promise<Record<string, DailyQuote>>;
  saveDailyQuote(quote: DailyQuote): Promise<DailyQuote>;

  saveFcmToken(studentId: string, token: string, pushEnabled: boolean): Promise<void>;
  createCheckoutSession(pricePlan: 'monthly' | 'annual'): Promise<{ url: string; activatedLocally?: boolean }>;
  createBillingPortalSession(): Promise<{ url: string; managedLocally?: boolean }>;
  subscribeStudentData(studentId: string, onChange: () => void): () => void;
}

let cachedService: DataService | null = null;

export function getDataService(): DataService {
  if (!cachedService) {
    cachedService = isFirebaseConfigured() ? new FirebaseService() : new LocalDemoService();
  }
  return cachedService;
}

export function resetDataServiceForTests(custom?: DataService): void {
  cachedService = custom ?? null;
}
