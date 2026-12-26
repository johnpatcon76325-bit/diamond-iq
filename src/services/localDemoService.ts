import type {
  AuthSession,
  BodyCompPlan,
  CoachProfile,
  CoachUpdate,
  DailyQuote,
  NutritionPlan,
  ProReference,
  ProgressPlan,
  ProvisionedCredentials,
  StudentProfile,
  UserRole,
  VideoClip,
  WorkoutPlan,
} from '../types/domain';
import { createInitialDemoState, type DemoSeedState } from '../data/sampleData';
import { buildDefaultSevenDaySchedule } from '../data/coachingLibrary';
import { formatLocalDateKey } from '../data/quoteBank';
import type { DataService, ProvisionStudentInput, RegisterCoachInput } from './dataService';

const STATE_KEY = 'diamondiq_demo_state_v1';
const SESSION_KEY = 'diamondiq_demo_session_v1';
const IDB_NAME = 'diamondiq_media_db';
const IDB_STORE = 'blobs';

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putIdbValue(key: string, value: Blob | string): Promise<void> {
  const db = await openBlobDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getIdbValue<T>(key: string): Promise<T | undefined> {
  const db = await openBlobDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function deleteIdbValue(key: string): Promise<void> {
  if (!key.startsWith('idb://')) return;
  try {
    const db = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup error in environments without IndexedDB
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export class LocalDemoService implements DataService {
  readonly isDemoMode = true;
  private listeners = new Map<string, Set<() => void>>();
  private objectUrls = new Map<string, string>();

  private loadState(): DemoSeedState {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as DemoSeedState;
        // Ensure existing local caches seamlessly receive the JohnnyBaseball Admin login
        if (parsed.credentials && !parsed.credentials.johnnybaseball) {
          const seed = createInitialDemoState();
          parsed.credentials.johnnybaseball = seed.credentials.johnnybaseball;
          localStorage.setItem(STATE_KEY, JSON.stringify(parsed));
        }
        return parsed;
      } catch {
        // reset corrupted local demo state
      }
    }
    const seed = createInitialDemoState();
    localStorage.setItem(STATE_KEY, JSON.stringify(seed));
    return seed;
  }

  private saveState(state: DemoSeedState): void {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }

  private notifyStudent(studentId: string): void {
    this.listeners.get(studentId)?.forEach((cb) => cb());
  }

  private requireSession(): AuthSession {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) throw new Error('Not authenticated. Please sign in.');
    return JSON.parse(raw) as AuthSession;
  }

  private assertCoachAccess(state: DemoSeedState, session: AuthSession): CoachProfile {
    if (session.role !== 'coach') {
      throw new Error('Coach permissions required.');
    }
    const coach = state.coaches[session.coachId];
    if (!coach) throw new Error('Coach workspace not found.');
    const active =
      coach.isFounder ||
      coach.subscriptionStatus === 'active' ||
      coach.subscriptionStatus === 'trialing';
    if (!active) {
      throw new Error('Active coach subscription required to manage or provision students.');
    }
    return coach;
  }

  private assertStudentAccess(state: DemoSeedState, session: AuthSession, studentId: string): StudentProfile {
    const roster = state.studentsByCoach[session.coachId] ?? [];
    const student = roster.find((s) => s.id === studentId);
    if (!student) {
      throw new Error('Unauthorized: student does not belong to your coaching roster.');
    }
    if (session.role === 'student' && session.studentId !== studentId) {
      throw new Error('Access denied: students can only access their own records.');
    }
    return student;
  }

  async getSession(): Promise<AuthSession | null> {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthSession;
    } catch {
      return null;
    }
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const state = this.loadState();
    const normalized = email.trim().toLowerCase();
    const cred = state.credentials[normalized];
    if (!cred || cred.password !== password) {
      throw new Error('Invalid email or password. Ask your coach for your DiamondIQ login credentials.');
    }

    let displayName = normalized;
    if (cred.role === 'coach') {
      displayName = state.coaches[cred.coachId]?.displayName ?? normalized;
    } else if (cred.studentId) {
      const stu = (state.studentsByCoach[cred.coachId] ?? []).find((s) => s.id === cred.studentId);
      displayName = stu?.name ?? normalized;
    }

    const session: AuthSession = {
      uid: cred.uid,
      email: normalized,
      role: cred.role,
      coachId: cred.coachId,
      studentId: cred.studentId,
      displayName,
      isDemoMode: true,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(SESSION_KEY);
  }

  async registerCoach(input: RegisterCoachInput): Promise<{ session: AuthSession; coach: CoachProfile }> {
    const state = this.loadState();
    const normalized = input.email.trim().toLowerCase();
    if (state.credentials[normalized]) {
      throw new Error('An account with that email already exists.');
    }

    const coachId = makeId('coach');
    const ownerUid = makeId('uid-coach');
    const coach: CoachProfile = {
      coachId,
      ownerUid,
      email: normalized,
      displayName: input.displayName.trim(),
      academyName: input.academyName.trim() || `${input.displayName.trim()} Baseball`,
      subscriptionStatus: input.subscriptionStatus ?? 'active',
      isFounder: false,
      defaultQuoteSendHour: 7,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
      createdAt: new Date().toISOString(),
    };

    state.coaches[coachId] = coach;
    state.studentsByCoach[coachId] = [];
    state.dailyQuotesByCoach[coachId] = {};
    state.proRefsByCoach[coachId] = [];
    state.credentials[normalized] = {
      email: normalized,
      password: input.password,
      uid: ownerUid,
      role: 'coach',
      coachId,
    };
    this.saveState(state);

    const session: AuthSession = {
      uid: ownerUid,
      email: normalized,
      role: 'coach',
      coachId,
      displayName: coach.displayName,
      isDemoMode: true,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return { session, coach };
  }

  async switchDemoRole(role: UserRole, studentId?: string): Promise<AuthSession> {
    const state = this.loadState();
    const current = await this.getSession();
    const coachId = current?.coachId ?? 'coach-founder-1';
    if (role === 'coach') {
      const coach = state.coaches[coachId] ?? Object.values(state.coaches)[0];
      const session: AuthSession = {
        uid: coach.ownerUid,
        email: coach.email,
        role: 'coach',
        coachId: coach.coachId,
        displayName: coach.displayName,
        isDemoMode: true,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return session;
    }

    const students = state.studentsByCoach[coachId] ?? [];
    const target = (studentId ? students.find((s) => s.id === studentId) : students[0]) ?? students[0];
    if (!target) throw new Error('No students available to preview.');
    const session: AuthSession = {
      uid: target.userUid,
      email: target.email,
      role: 'student',
      coachId,
      studentId: target.id,
      displayName: target.name,
      isDemoMode: true,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async getCoachProfile(coachId?: string): Promise<CoachProfile | null> {
    const state = this.loadState();
    const session = await this.getSession();
    const id = coachId ?? session?.coachId;
    if (!id) return null;
    return state.coaches[id] ?? null;
  }

  async updateCoachProfile(patch: Partial<CoachProfile>): Promise<CoachProfile> {
    const state = this.loadState();
    const session = this.requireSession();
    if (session.role !== 'coach') throw new Error('Coach permissions required.');
    const existing = state.coaches[session.coachId];
    if (!existing) throw new Error('Coach not found.');
    const updated: CoachProfile = { ...existing, ...patch, coachId: existing.coachId };
    state.coaches[existing.coachId] = updated;
    this.saveState(state);
    return updated;
  }

  async listStudents(): Promise<StudentProfile[]> {
    const state = this.loadState();
    const session = this.requireSession();
    if (session.role === 'student') {
      const list = state.studentsByCoach[session.coachId] ?? [];
      return list.filter((s) => s.id === session.studentId);
    }
    return [...(state.studentsByCoach[session.coachId] ?? [])];
  }

  async getStudent(studentId: string): Promise<StudentProfile | null> {
    const list = await this.listStudents();
    return list.find((s) => s.id === studentId) ?? null;
  }

  async provisionStudent(
    input: ProvisionStudentInput
  ): Promise<{ student: StudentProfile; credentials: ProvisionedCredentials }> {
    const state = this.loadState();
    const session = this.requireSession();
    const coach = this.assertCoachAccess(state, session);

    const normalizedEmail = input.email.trim().toLowerCase();
    if (!normalizedEmail || !input.password || input.password.length < 6) {
      throw new Error('Student email and password (at least 6 characters) are required.');
    }
    if (state.credentials[normalizedEmail]) {
      throw new Error('That email is already registered.');
    }

    const studentId = makeId('stu');
    const userUid = makeId('uid-stu');
    const today = formatLocalDateKey();
    const nowIso = new Date().toISOString();

    const student: StudentProfile = {
      id: studentId,
      coachId: coach.coachId,
      userUid,
      email: normalizedEmail,
      name: input.name.trim(),
      age: input.age,
      gradYear: input.gradYear,
      position: input.position.trim() || 'UTIL',
      bats: input.bats,
      throws: input.throws,
      height: input.height?.trim() || '5\'10"',
      weightLbs: input.weightLbs ?? 165,
      goals: input.goals?.trim() || 'Build repeatable power transfer and hit next milestone tier.',
      latestPowerScore: 0,
      latestPowerTier: 'yellow',
      unreadUploads: 0,
      pushEnabled: false,
      fcmTokens: [],
      timezone: coach.timezone,
      updatedAt: nowIso,
    };

    state.studentsByCoach[coach.coachId] = [student, ...(state.studentsByCoach[coach.coachId] ?? [])];
    state.credentials[normalizedEmail] = {
      email: normalizedEmail,
      password: input.password,
      uid: userUid,
      role: 'student',
      coachId: coach.coachId,
      studentId,
    };
    state.videosByStudent[studentId] = [];
    state.workoutsByStudent[studentId] = {
      studentId,
      title: 'Starter Strength & Explosiveness Plan',
      updatedAt: nowIso,
      days: [
        {
          id: makeId('day'),
          dayLabel: 'Monday / Thursday',
          focus: 'Lower-Half Strength & Core',
          exercises: [
            {
              id: makeId('ex'),
              name: 'Goblet Squat',
              category: 'strength',
              sets: 3,
              reps: '8',
              loadNote: 'Moderate load',
              cue: 'Control depth and drive explosively through midfoot.',
              completedDates: [],
            },
            {
              id: makeId('ex'),
              name: 'Rotational Med-Ball Throw',
              category: 'quickness',
              sets: 3,
              reps: '6 / side',
              loadNote: '6–8 lb ball',
              cue: 'Lead with hips while keeping hands connected.',
              completedDates: [],
            },
          ],
        },
      ],
    };
    state.nutritionByStudent[studentId] = {
      studentId,
      updatedAt: nowIso,
      targets: { calories: 2800, proteinG: 160, carbsG: 350, hydrationOz: 100 },
      coachNotes: 'Prioritize protein + hydration daily to support strength gains.',
      meals: [
        {
          id: makeId('meal'),
          timing: 'Morning',
          title: 'Breakfast Foundation',
          items: ['3 eggs', 'Oatmeal + fruit', '20 oz water'],
          notes: 'Start every morning fueled.',
        },
        {
          id: makeId('meal'),
          timing: 'Post-Training',
          title: 'Recovery Meal',
          items: ['Lean protein + rice/potatoes + greens', '24 oz water'],
          notes: 'Within 45 minutes of training.',
        },
      ],
      dailyCheckoffs: {},
    };

    const baselineEntry = {
      maxMph: input.baselineMaxMph,
      exitVelo: input.baselineExitVelo,
      popTimeSec: input.baselinePopTimeSec,
      powerTransferScore: 68,
      recordedAt: today,
    };
    state.progressByStudent[studentId] = {
      studentId,
      updatedAt: nowIso,
      baseline: baselineEntry,
      metricHistory: [
        {
          id: makeId('metric'),
          date: today,
          maxMph: input.baselineMaxMph,
          exitVelo: input.baselineExitVelo,
          popTimeSec: input.baselinePopTimeSec,
          powerTransferScore: 68,
          source: 'baseline',
          note: 'Initial Baseline',
        },
      ],
      currentGoal: {
        id: makeId('goal'),
        tierNumber: 1,
        title: 'Tier 1: Foundation & Power Transfer',
        targetSummary: 'Complete 4 incremental thresholds to unlock Tier 2',
        thresholds: [
          {
            id: makeId('th'),
            label: 'Strength Threshold',
            category: 'strength',
            currentValue: 0,
            targetValue: 3,
            unit: 'lift checks',
            completed: false,
          },
          {
            id: makeId('th'),
            label: 'Quickness Threshold',
            category: 'quickness',
            currentValue: 0,
            targetValue: 2,
            unit: 'explosive checks',
            completed: false,
          },
          {
            id: makeId('th'),
            label: 'Nutrition & Strength Threshold',
            category: 'nutrition_strength',
            currentValue: 0,
            targetValue: 3,
            unit: 'daily fuel checks',
            completed: false,
          },
          {
            id: makeId('th'),
            label: 'Power Transfer Threshold',
            category: 'power_transfer',
            currentValue: 68,
            targetValue: 80,
            unit: '% efficiency',
            completed: false,
          },
        ],
      },
      completedGoals: [],
    };
    state.updatesByStudent[studentId] = [
      {
        id: makeId('upd'),
        studentId,
        authorId: coach.ownerUid,
        authorRole: 'coach',
        authorName: coach.displayName,
        message: `Welcome to ${coach.academyName}! Complete your Profile tab and upload your first clip whenever you're ready.`,
        category: 'daily_note',
        createdAt: nowIso,
        readByStudent: false,
      },
    ];

    this.saveState(state);

    const appUrl = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://diamondiq.app';
    return {
      student,
      credentials: {
        studentId,
        name: student.name,
        email: normalizedEmail,
        password: input.password,
        appUrl,
      },
    };
  }

  async updateStudentProfile(studentId: string, patch: Partial<StudentProfile>): Promise<StudentProfile> {
    const state = this.loadState();
    const session = this.requireSession();
    if (session.role === 'student' && session.studentId !== studentId) {
      throw new Error('Cannot edit another student profile.');
    }
    const list = state.studentsByCoach[session.coachId] ?? [];
    const idx = list.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Student not found.');
    const updated: StudentProfile = {
      ...list[idx],
      ...patch,
      id: studentId,
      coachId: session.coachId,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    state.studentsByCoach[session.coachId] = list;
    this.saveState(state);
    this.notifyStudent(studentId);
    return updated;
  }

  async updateStudentPassword(newPassword: string): Promise<void> {
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters.');
    const state = this.loadState();
    const session = this.requireSession();
    const key = session.email.trim().toLowerCase();
    const cred = state.credentials[key];
    if (!cred) throw new Error('Account credentials not found.');
    cred.password = newPassword;
    this.saveState(state);
  }

  async listVideos(studentId: string): Promise<VideoClip[]> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    const clips = state.videosByStudent[studentId] ?? [];
    const hydrated: VideoClip[] = [];
    for (const clip of clips) {
      if (clip.poseBlobUrl && clip.poseBlobUrl.startsWith('idb://pose/') && clip.poseFrames.length === 0) {
        try {
          const rawJson = await getIdbValue<string>(clip.poseBlobUrl);
          if (typeof rawJson === 'string') {
            hydrated.push({ ...clip, poseFrames: JSON.parse(rawJson) });
            continue;
          }
        } catch {
          // fallback to stored frames
        }
      }
      hydrated.push(clip);
    }
    return hydrated;
  }

  async saveVideo(studentId: string, clip: VideoClip, mediaBlob?: Blob): Promise<VideoClip> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    let videoUrl = clip.videoUrl;
    if (mediaBlob) {
      const key = `idb://video/${clip.id}`;
      await putIdbValue(key, mediaBlob);
      videoUrl = key;
    }
    let poseBlobUrl = clip.poseBlobUrl;
    let storedFrames = clip.poseFrames;
    if (clip.poseFrames.length > 0) {
      const poseKey = `idb://pose/${clip.id}`;
      await putIdbValue(poseKey, JSON.stringify(clip.poseFrames));
      poseBlobUrl = poseKey;
      storedFrames = [];
    }

    const persistedClip: VideoClip = { ...clip, studentId, videoUrl, poseBlobUrl, poseFrames: storedFrames };
    const existing = state.videosByStudent[studentId] ?? [];
    const idx = existing.findIndex((v) => v.id === persistedClip.id);
    if (idx >= 0) existing[idx] = persistedClip;
    else existing.unshift(persistedClip);
    state.videosByStudent[studentId] = existing;
    this.saveState(state);
    this.notifyStudent(studentId);
    return { ...persistedClip, poseFrames: clip.poseFrames };
  }

  async deleteVideo(studentId: string, videoId: string): Promise<void> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    const existing = state.videosByStudent[studentId] ?? [];
    const target = existing.find((v) => v.id === videoId);
    if (!target) return;

    state.videosByStudent[studentId] = existing.filter((v) => v.id !== videoId);
    this.saveState(state);

    // Clean up local IndexedDB blobs & object URLs for the deleted clip only
    const keysToClean: string[] = [];
    if (target.videoUrl.startsWith('idb://')) keysToClean.push(target.videoUrl);
    if (target.poseBlobUrl?.startsWith('idb://')) keysToClean.push(target.poseBlobUrl);
    for (const bd of target.breakdowns ?? []) {
      if (bd.audioUrl?.startsWith('idb://')) keysToClean.push(bd.audioUrl);
    }
    for (const key of keysToClean) {
      const cachedUrl = this.objectUrls.get(key);
      if (cachedUrl) {
        URL.revokeObjectURL(cachedUrl);
        this.objectUrls.delete(key);
      }
      await deleteIdbValue(key);
    }
    this.notifyStudent(studentId);
  }

  async saveAudioBlob(studentId: string, key: string, blob: Blob): Promise<string> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    const idbKey = `idb://audio/${studentId}/${key}`;
    await putIdbValue(idbKey, blob);
    return idbKey;
  }

  async getMediaUrl(keyOrUrl: string): Promise<string> {
    if (!keyOrUrl.startsWith('idb://')) return keyOrUrl;
    const cached = this.objectUrls.get(keyOrUrl);
    if (cached) return cached;
    const blob = await getIdbValue<Blob>(keyOrUrl);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    this.objectUrls.set(keyOrUrl, url);
    return url;
  }

  async getWorkoutPlan(studentId: string): Promise<WorkoutPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    const existing = state.workoutsByStudent[studentId];
    if (existing && existing.days.some((d) => Boolean(d.weekday))) {
      return existing;
    }
    const upgraded: WorkoutPlan = {
      studentId,
      title: existing?.title || 'Weekly Hybrid Schedule (Global Theory + Reflex & Nature)',
      updatedAt: new Date().toISOString(),
      days: buildDefaultSevenDaySchedule(),
    };
    state.workoutsByStudent[studentId] = upgraded;
    this.saveState(state);
    return upgraded;
  }

  async saveWorkoutPlan(plan: WorkoutPlan): Promise<WorkoutPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, plan.studentId);
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    state.workoutsByStudent[plan.studentId] = saved;
    this.saveState(state);
    this.notifyStudent(plan.studentId);
    return saved;
  }

  async getNutritionPlan(studentId: string): Promise<NutritionPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    return (
      state.nutritionByStudent[studentId] ?? {
        studentId,
        updatedAt: new Date().toISOString(),
        targets: { calories: 2800, proteinG: 160, carbsG: 350, hydrationOz: 100 },
        coachNotes: '',
        meals: [],
        dailyCheckoffs: {},
      }
    );
  }

  async saveNutritionPlan(plan: NutritionPlan): Promise<NutritionPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, plan.studentId);
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    state.nutritionByStudent[plan.studentId] = saved;
    this.saveState(state);
    this.notifyStudent(plan.studentId);
    return saved;
  }

  async updateNutritionCheckoffs(
    studentId: string,
    dailyCheckoffs: Record<string, string[]>
  ): Promise<NutritionPlan> {
    const current = await this.getNutritionPlan(studentId);
    return this.saveNutritionPlan({ ...current, dailyCheckoffs });
  }

  async getProgressPlan(studentId: string): Promise<ProgressPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    const existing = state.progressByStudent[studentId];
    if (existing) return existing;
    const today = formatLocalDateKey();
    return {
      studentId,
      updatedAt: new Date().toISOString(),
      baseline: { recordedAt: today },
      metricHistory: [],
      currentGoal: {
        id: 'goal-default',
        tierNumber: 1,
        title: 'Tier 1: Performance Foundation',
        targetSummary: 'Complete incremental thresholds',
        thresholds: [],
      },
      completedGoals: [],
    };
  }

  async saveProgressPlan(plan: ProgressPlan): Promise<ProgressPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, plan.studentId);
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    state.progressByStudent[plan.studentId] = saved;
    this.saveState(state);
    this.notifyStudent(plan.studentId);
    return saved;
  }

  async getBodyCompPlan(studentId: string): Promise<BodyCompPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    const student = this.assertStudentAccess(state, session, studentId);
    const existing = state.bodyCompByStudent?.[studentId];
    if (existing) return existing;
    const seed = createInitialDemoState();
    if (seed.bodyCompByStudent?.[studentId]) return seed.bodyCompByStudent[studentId];
    return {
      studentId,
      height: student.height || '5\'11"',
      weightLbs: student.weightLbs || 170,
      updatedAt: new Date().toISOString(),
      maxLifts: {
        backSquatLbs: 215,
        trapBarDeadliftLbs: 265,
        benchPressLbs: 155,
        bentOverRowLbs: 140,
        overheadPressLbs: 95,
        rotationalPowerLbs: 55,
        gripLbs: 105,
        calfRaiseLbs: 200,
      },
    };
  }

  async saveBodyCompPlan(plan: BodyCompPlan): Promise<BodyCompPlan> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, plan.studentId);
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    state.bodyCompByStudent = { ...(state.bodyCompByStudent ?? {}), [plan.studentId]: saved };
    this.saveState(state);
    this.notifyStudent(plan.studentId);
    return saved;
  }

  async listUpdates(studentId: string): Promise<CoachUpdate[]> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    return [...(state.updatesByStudent[studentId] ?? [])];
  }

  async postUpdate(update: Omit<CoachUpdate, 'id' | 'createdAt'>): Promise<CoachUpdate> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, update.studentId);
    const created: CoachUpdate = {
      ...update,
      id: makeId('upd'),
      createdAt: new Date().toISOString(),
    };
    state.updatesByStudent[update.studentId] = [created, ...(state.updatesByStudent[update.studentId] ?? [])];
    this.saveState(state);
    this.notifyStudent(update.studentId);
    return created;
  }

  async markUpdatesRead(studentId: string): Promise<void> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertStudentAccess(state, session, studentId);
    const list = state.updatesByStudent[studentId] ?? [];
    state.updatesByStudent[studentId] = list.map((u) => ({ ...u, readByStudent: true }));
    this.saveState(state);
    this.notifyStudent(studentId);
  }

  async listProReferences(): Promise<ProReference[]> {
    const state = this.loadState();
    const session = await this.getSession();
    if (!session) return [];
    return [...(state.proRefsByCoach[session.coachId] ?? [])];
  }

  async saveProReference(ref: ProReference, mediaBlob?: Blob): Promise<ProReference> {
    const state = this.loadState();
    const session = this.requireSession();
    let videoUrl = ref.videoUrl;
    if (mediaBlob) {
      const key = `idb://pro/${ref.id}`;
      await putIdbValue(key, mediaBlob);
      videoUrl = key;
    }
    const saved: ProReference = { ...ref, coachId: session.coachId, videoUrl };
    const existing = state.proRefsByCoach[session.coachId] ?? [];
    state.proRefsByCoach[session.coachId] = [saved, ...existing.filter((r) => r.id !== saved.id)];
    this.saveState(state);
    return saved;
  }

  async deleteProReference(refId: string): Promise<void> {
    const state = this.loadState();
    const session = this.requireSession();
    this.assertCoachAccess(state, session);
    const existing = state.proRefsByCoach[session.coachId] ?? [];
    const target = existing.find((r) => r.id === refId);
    if (!target) return;
    state.proRefsByCoach[session.coachId] = existing.filter((r) => r.id !== refId);
    this.saveState(state);
    if (target.videoUrl?.startsWith('idb://')) {
      const cachedUrl = this.objectUrls.get(target.videoUrl);
      if (cachedUrl) {
        URL.revokeObjectURL(cachedUrl);
        this.objectUrls.delete(target.videoUrl);
      }
      await deleteIdbValue(target.videoUrl);
    }
  }

  async getDailyQuotes(coachId?: string): Promise<Record<string, DailyQuote>> {
    const state = this.loadState();
    const session = await this.getSession();
    const id = coachId ?? session?.coachId ?? 'coach-founder-1';
    return { ...(state.dailyQuotesByCoach[id] ?? {}) };
  }

  async saveDailyQuote(quote: DailyQuote): Promise<DailyQuote> {
    const state = this.loadState();
    const session = this.requireSession();
    if (session.role !== 'coach') throw new Error('Only coaches can schedule daily quotes.');
    const existing = state.dailyQuotesByCoach[session.coachId] ?? {};
    existing[quote.dateKey] = quote;
    state.dailyQuotesByCoach[session.coachId] = existing;
    this.saveState(state);
    return quote;
  }

  async saveFcmToken(studentId: string, token: string, pushEnabled: boolean): Promise<void> {
    const student = await this.getStudent(studentId);
    if (!student) return;
    const tokens = token ? Array.from(new Set([...student.fcmTokens, token])) : student.fcmTokens;
    await this.updateStudentProfile(studentId, { fcmTokens: tokens, pushEnabled });
  }

  async createCheckoutSession(_pricePlan: 'monthly' | 'annual'): Promise<{ url: string; activatedLocally?: boolean }> {
    await this.updateCoachProfile({ subscriptionStatus: 'active' });
    return { url: '#activated-demo', activatedLocally: true };
  }

  async createBillingPortalSession(): Promise<{ url: string; managedLocally?: boolean }> {
    return { url: '#billing-demo', managedLocally: true };
  }

  subscribeStudentData(studentId: string, onChange: () => void): () => void {
    const set = this.listeners.get(studentId) ?? new Set();
    set.add(onChange);
    this.listeners.set(studentId, set);
    return () => {
      set.delete(onChange);
    };
  }
}
