import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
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
import { formatLocalDateKey } from '../data/quoteBank';
import type { DataService, ProvisionStudentInput, RegisterCoachInput } from './dataService';
import { getFirebaseClients } from './firebaseClient';

export class FirebaseService implements DataService {
  readonly isDemoMode = false;

  private async resolveSession(): Promise<AuthSession | null> {
    const { auth } = getFirebaseClients();
    const user =
      auth.currentUser ??
      (await new Promise<User | null>((resolve) => {
        const unsub = onAuthStateChanged(auth, (u) => {
          unsub();
          resolve(u);
        });
      }));
    if (!user) return null;
    const tokenResult = await user.getIdTokenResult(false);
    const claims = tokenResult.claims;
    const role = (claims.role as UserRole) || 'coach';
    const coachId = (claims.coachId as string) || user.uid;
    const studentId = claims.studentId as string | undefined;

    return {
      uid: user.uid,
      email: user.email || '',
      role,
      coachId,
      studentId,
      displayName: user.displayName || user.email || 'Athlete',
      isDemoMode: false,
    };
  }

  private async requireSession(): Promise<AuthSession> {
    const s = await this.resolveSession();
    if (!s) throw new Error('Not signed in.');
    return s;
  }

  async getSession(): Promise<AuthSession | null> {
    return this.resolveSession();
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const { auth } = getFirebaseClients();
    await signInWithEmailAndPassword(auth, email.trim(), password);
    const session = await this.resolveSession();
    if (!session) throw new Error('Unable to load user session.');
    return session;
  }

  async signOut(): Promise<void> {
    const { auth } = getFirebaseClients();
    await fbSignOut(auth);
  }

  async registerCoach(input: RegisterCoachInput): Promise<{ session: AuthSession; coach: CoachProfile }> {
    const { auth, db } = getFirebaseClients();
    const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    const coachId = cred.user.uid;
    const coach: CoachProfile = {
      coachId,
      ownerUid: cred.user.uid,
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      academyName: input.academyName.trim() || `${input.displayName.trim()} Baseball`,
      subscriptionStatus: 'past_due', // upgraded via Stripe webhook or founder bypass
      isFounder: false,
      defaultQuoteSendHour: 7,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'coaches', coachId), coach);
    const session = await this.requireSession();
    return { session, coach };
  }

  async getCoachProfile(coachId?: string): Promise<CoachProfile | null> {
    const { db } = getFirebaseClients();
    const session = await this.resolveSession();
    const id = coachId ?? session?.coachId;
    if (!id) return null;
    const snap = await getDoc(doc(db, 'coaches', id));
    return snap.exists() ? (snap.data() as CoachProfile) : null;
  }

  async updateCoachProfile(patch: Partial<CoachProfile>): Promise<CoachProfile> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const docRef = doc(db, 'coaches', session.coachId);
    await updateDoc(docRef, patch);
    const snap = await getDoc(docRef);
    return snap.data() as CoachProfile;
  }

  async listStudents(): Promise<StudentProfile[]> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    if (session.role === 'student' && session.studentId) {
      const snap = await getDoc(doc(db, 'coaches', session.coachId, 'students', session.studentId));
      return snap.exists() ? [snap.data() as StudentProfile] : [];
    }
    const snap = await getDocs(collection(db, 'coaches', session.coachId, 'students'));
    return snap.docs.map((d) => d.data() as StudentProfile);
  }

  async getStudent(studentId: string): Promise<StudentProfile | null> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const snap = await getDoc(doc(db, 'coaches', session.coachId, 'students', studentId));
    return snap.exists() ? (snap.data() as StudentProfile) : null;
  }

  async provisionStudent(
    input: ProvisionStudentInput
  ): Promise<{ student: StudentProfile; credentials: ProvisionedCredentials }> {
    const { functions } = getFirebaseClients();
    const callable = httpsCallable<
      ProvisionStudentInput & { appUrl: string },
      { student: StudentProfile; credentials: ProvisionedCredentials }
    >(functions, 'provisionStudentAccount');
    const res = await callable({ ...input, appUrl: window.location.origin });
    return res.data;
  }

  async updateStudentProfile(studentId: string, patch: Partial<StudentProfile>): Promise<StudentProfile> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const ref = doc(db, 'coaches', session.coachId, 'students', studentId);
    await updateDoc(ref, { ...patch, updatedAt: new Date().toISOString() });
    const snap = await getDoc(ref);
    return snap.data() as StudentProfile;
  }

  async updateStudentPassword(newPassword: string): Promise<void> {
    const { auth } = getFirebaseClients();
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updatePassword(auth.currentUser, newPassword);
  }

  async listVideos(studentId: string): Promise<VideoClip[]> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const q = query(
      collection(db, 'coaches', session.coachId, 'students', studentId, 'videos'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    const clips = snap.docs.map((d) => d.data() as VideoClip);
    return Promise.all(
      clips.map(async (clip) => {
        if (clip.poseBlobUrl && clip.poseFrames.length === 0) {
          try {
            const resp = await fetch(clip.poseBlobUrl);
            if (resp.ok) {
              return { ...clip, poseFrames: await resp.json() };
            }
          } catch {
            // keep empty frames on offline fetch error
          }
        }
        return clip;
      })
    );
  }

  async saveVideo(studentId: string, clip: VideoClip, mediaBlob?: Blob): Promise<VideoClip> {
    const { db, storage } = getFirebaseClients();
    const session = await this.requireSession();
    let videoUrl = clip.videoUrl;
    if (mediaBlob) {
      const sRef = storageRef(storage, `coaches/${session.coachId}/students/${studentId}/videos/${clip.id}`);
      await uploadBytes(sRef, mediaBlob, { contentType: mediaBlob.type || 'video/mp4' });
      videoUrl = await getDownloadURL(sRef);
    }
    let poseBlobUrl = clip.poseBlobUrl;
    if (clip.poseFrames.length > 0) {
      const poseRef = storageRef(storage, `coaches/${session.coachId}/students/${studentId}/pose/${clip.id}.json`);
      await uploadBytes(
        poseRef,
        new Blob([JSON.stringify(clip.poseFrames)], { type: 'application/json' }),
        { contentType: 'application/json' }
      );
      poseBlobUrl = await getDownloadURL(poseRef);
    }
    // Keep Firestore doc well under 1 MiB limit by offloading poseFrames to Cloud Storage
    const docPayload: VideoClip = {
      ...clip,
      studentId,
      videoUrl,
      ...(poseBlobUrl ? { poseBlobUrl } : {}),
      poseFrames: [],
    };
    await setDoc(doc(db, 'coaches', session.coachId, 'students', studentId, 'videos', clip.id), docPayload);
    return { ...docPayload, poseFrames: clip.poseFrames };
  }

  async deleteVideo(studentId: string, videoId: string): Promise<void> {
    const { db, storage } = getFirebaseClients();
    const session = await this.requireSession();
    await deleteDoc(doc(db, 'coaches', session.coachId, 'students', studentId, 'videos', videoId));
    const paths = [
      `coaches/${session.coachId}/students/${studentId}/videos/${videoId}`,
      `coaches/${session.coachId}/students/${studentId}/pose/${videoId}.json`,
    ];
    for (const p of paths) {
      await deleteObject(storageRef(storage, p)).catch(() => undefined);
    }
  }

  async saveAudioBlob(studentId: string, key: string, blob: Blob): Promise<string> {
    const { storage } = getFirebaseClients();
    const session = await this.requireSession();
    const sRef = storageRef(storage, `coaches/${session.coachId}/students/${studentId}/breakdowns/${key}.wav`);
    await uploadBytes(sRef, blob, { contentType: 'audio/wav' });
    return getDownloadURL(sRef);
  }

  async getMediaUrl(keyOrUrl: string): Promise<string> {
    return keyOrUrl;
  }

  async getWorkoutPlan(studentId: string): Promise<WorkoutPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const snap = await getDoc(doc(db, 'coaches', session.coachId, 'students', studentId, 'plans', 'workout'));
    return snap.exists()
      ? (snap.data() as WorkoutPlan)
      : { studentId, title: 'Training Plan', updatedAt: new Date().toISOString(), days: [] };
  }

  async saveWorkoutPlan(plan: WorkoutPlan): Promise<WorkoutPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, 'coaches', session.coachId, 'students', plan.studentId, 'plans', 'workout'), saved);
    return saved;
  }

  async getNutritionPlan(studentId: string): Promise<NutritionPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const snap = await getDoc(doc(db, 'coaches', session.coachId, 'students', studentId, 'plans', 'nutrition'));
    return snap.exists()
      ? (snap.data() as NutritionPlan)
      : {
          studentId,
          updatedAt: new Date().toISOString(),
          targets: { calories: 2800, proteinG: 160, carbsG: 350, hydrationOz: 100 },
          coachNotes: '',
          meals: [],
          dailyCheckoffs: {},
        };
  }

  async saveNutritionPlan(plan: NutritionPlan): Promise<NutritionPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, 'coaches', session.coachId, 'students', plan.studentId, 'plans', 'nutrition'), saved);
    return saved;
  }

  async updateNutritionCheckoffs(
    studentId: string,
    dailyCheckoffs: Record<string, string[]>
  ): Promise<NutritionPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const ref = doc(db, 'coaches', session.coachId, 'students', studentId, 'plans', 'nutrition');
    await updateDoc(ref, { dailyCheckoffs, updatedAt: new Date().toISOString() });
    const snap = await getDoc(ref);
    return snap.data() as NutritionPlan;
  }

  async getProgressPlan(studentId: string): Promise<ProgressPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const snap = await getDoc(doc(db, 'coaches', session.coachId, 'students', studentId, 'plans', 'progress'));
    if (snap.exists()) return snap.data() as ProgressPlan;
    return {
      studentId,
      updatedAt: new Date().toISOString(),
      baseline: { recordedAt: formatLocalDateKey() },
      metricHistory: [],
      currentGoal: {
        id: 'goal-t1',
        tierNumber: 1,
        title: 'Tier 1: Foundation',
        targetSummary: 'Complete incremental thresholds',
        thresholds: [],
      },
      completedGoals: [],
    };
  }

  async saveProgressPlan(plan: ProgressPlan): Promise<ProgressPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const saved = { ...plan, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, 'coaches', session.coachId, 'students', plan.studentId, 'plans', 'progress'), saved);
    return saved;
  }

  async getBodyCompPlan(studentId: string): Promise<BodyCompPlan> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const snap = await getDoc(doc(db, 'coaches', session.coachId, 'students', studentId, 'plans', 'bodycomp'));
    if (snap.exists()) return snap.data() as BodyCompPlan;
    const student = await this.getStudent(studentId);
    return {
      studentId,
      height: student?.height || '5\'11"',
      weightLbs: student?.weightLbs || 170,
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
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const saved: BodyCompPlan = {
      studentId: plan.studentId,
      height: plan.height,
      weightLbs: plan.weightLbs,
      maxLifts: plan.maxLifts,
      updatedAt: new Date().toISOString(),
      ...(typeof plan.bodyFatPct === 'number' && Number.isFinite(plan.bodyFatPct)
        ? { bodyFatPct: plan.bodyFatPct }
        : {}),
      ...(typeof plan.coachNotes === 'string' ? { coachNotes: plan.coachNotes } : {}),
    };
    await setDoc(doc(db, 'coaches', session.coachId, 'students', plan.studentId, 'plans', 'bodycomp'), saved);
    return saved;
  }

  async listUpdates(studentId: string): Promise<CoachUpdate[]> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const q = query(
      collection(db, 'coaches', session.coachId, 'students', studentId, 'updates'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CoachUpdate);
  }

  async postUpdate(update: Omit<CoachUpdate, 'id' | 'createdAt'>): Promise<CoachUpdate> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const id = `upd-${Date.now()}`;
    const created: CoachUpdate = { ...update, id, createdAt: new Date().toISOString() };
    await setDoc(doc(db, 'coaches', session.coachId, 'students', update.studentId, 'updates', id), created);
    return created;
  }

  async markUpdatesRead(studentId: string): Promise<void> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const q = query(
      collection(db, 'coaches', session.coachId, 'students', studentId, 'updates'),
      where('readByStudent', '==', false)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    // Chunk batches safely under Firestore's 500-write limit
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { readByStudent: true }));
      await batch.commit();
    }
  }

  async listProReferences(): Promise<ProReference[]> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    const snap = await getDocs(collection(db, 'coaches', session.coachId, 'proReferences'));
    return snap.docs.map((d) => d.data() as ProReference);
  }

  async saveProReference(ref: ProReference, mediaBlob?: Blob): Promise<ProReference> {
    const { db, storage } = getFirebaseClients();
    const session = await this.requireSession();
    let videoUrl = ref.videoUrl;
    if (mediaBlob) {
      const sRef = storageRef(storage, `coaches/${session.coachId}/proReferences/${ref.id}`);
      await uploadBytes(sRef, mediaBlob);
      videoUrl = await getDownloadURL(sRef);
    }
    const saved: ProReference = { ...ref, coachId: session.coachId, videoUrl };
    await setDoc(doc(db, 'coaches', session.coachId, 'proReferences', ref.id), saved);
    return saved;
  }

  async deleteProReference(refId: string): Promise<void> {
    const { db, storage } = getFirebaseClients();
    const session = await this.requireSession();
    await deleteDoc(doc(db, 'coaches', session.coachId, 'proReferences', refId));
    await deleteObject(storageRef(storage, `coaches/${session.coachId}/proReferences/${refId}`)).catch(() => undefined);
  }

  async getDailyQuotes(coachId?: string): Promise<Record<string, DailyQuote>> {
    const { db } = getFirebaseClients();
    const session = await this.resolveSession();
    const id = coachId ?? session?.coachId;
    if (!id) return {};
    const snap = await getDocs(collection(db, 'coaches', id, 'dailyQuotes'));
    const out: Record<string, DailyQuote> = {};
    snap.docs.forEach((d) => {
      const q = d.data() as DailyQuote;
      out[q.dateKey] = q;
    });
    return out;
  }

  async saveDailyQuote(quote: DailyQuote): Promise<DailyQuote> {
    const { db } = getFirebaseClients();
    const session = await this.requireSession();
    await setDoc(doc(db, 'coaches', session.coachId, 'dailyQuotes', quote.dateKey), quote);
    return quote;
  }

  async saveFcmToken(studentId: string, token: string, pushEnabled: boolean): Promise<void> {
    const student = await this.getStudent(studentId);
    if (!student) return;
    const tokens = token
      ? Array.from(new Set([...student.fcmTokens, token])).slice(-10)
      : student.fcmTokens;
    await this.updateStudentProfile(studentId, { fcmTokens: tokens, pushEnabled });
  }

  async createCheckoutSession(pricePlan: 'monthly' | 'annual'): Promise<{ url: string }> {
    const { functions } = getFirebaseClients();
    const callable = httpsCallable<{ pricePlan: string; origin: string }, { url: string }>(
      functions,
      'createCoachCheckoutSession'
    );
    const res = await callable({ pricePlan, origin: window.location.origin });
    return res.data;
  }

  async createBillingPortalSession(): Promise<{ url: string }> {
    const { functions } = getFirebaseClients();
    const callable = httpsCallable<{ origin: string }, { url: string }>(
      functions,
      'createBillingPortalSession'
    );
    const res = await callable({ origin: window.location.origin });
    return res.data;
  }

  subscribeStudentData(studentId: string, onChange: () => void): () => void {
    let active = true;
    const unsubs: (() => void)[] = [];
    this.resolveSession().then((session) => {
      if (!active || !session) return;
      const { db } = getFirebaseClients();
      unsubs.push(onSnapshot(doc(db, 'coaches', session.coachId, 'students', studentId), () => onChange()));
      unsubs.push(
        onSnapshot(collection(db, 'coaches', session.coachId, 'students', studentId, 'videos'), () => onChange())
      );
      unsubs.push(
        onSnapshot(collection(db, 'coaches', session.coachId, 'students', studentId, 'plans'), () => onChange())
      );
      unsubs.push(
        onSnapshot(collection(db, 'coaches', session.coachId, 'students', studentId, 'updates'), () => onChange())
      );
    });
    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }
}
