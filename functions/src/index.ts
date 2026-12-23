import * as admin from 'firebase-admin';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import Stripe from 'stripe';
import {
  authorizeCoachProvisionCall,
  canCoachProvisionStudents,
  getLocalHourAndDateKey,
  isPermanentInvalidTokenError,
  resolveDailyQuoteForCoach,
  shouldSendMorningQuoteNow,
  validateCheckoutOrigin,
} from './logic.js';

admin.initializeApp();

const db = admin.firestore();
const auth = admin.auth();

function getFounderEmails(): string[] {
  return (process.env.FOUNDER_COACH_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function getAllowedOrigins(): string[] {
  const configured = (process.env.ALLOWED_APP_ORIGINS || 'https://diamondiq.app')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : ['https://diamondiq.app'];
}

function getStripeClient(): Stripe {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    throw new HttpsError('failed-precondition', 'STRIPE_SECRET_KEY is not configured.');
  }
  return new Stripe(secret);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Coach-only Callable Function: provisions a student's Firebase Auth login + password
 * and sets verified Custom Claims { role: 'student', coachId, studentId }.
 */
export const provisionStudentAccount = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Coach authentication required.');
  }
  if (request.auth.token.role === 'student') {
    throw new HttpsError('permission-denied', 'Students cannot provision accounts.');
  }

  const candidateCoachId =
    request.auth.token.role === 'coach'
      ? (request.auth.token.coachId as string) || request.auth.uid
      : request.auth.uid;

  const coachRef = db.collection('coaches').doc(candidateCoachId);
  const coachSnap = await coachRef.get();
  if (!coachSnap.exists) {
    throw new HttpsError('permission-denied', 'Coach profile not found.');
  }

  const coachData = coachSnap.data() as {
    email: string;
    displayName: string;
    academyName: string;
    isFounder?: boolean;
    subscriptionStatus?: string;
    timezone?: string;
  };

  const authz = authorizeCoachProvisionCall(
    {
      uid: request.auth.uid,
      role: request.auth.token.role as string | undefined,
      coachId: request.auth.token.coachId as string | undefined,
      email: request.auth.token.email as string | undefined,
      email_verified: request.auth.token.email_verified as boolean | undefined,
    },
    coachData,
    getFounderEmails()
  );

  if (!authz.allowed) {
    throw new HttpsError('permission-denied', authz.reason || 'Coach authorization failed.');
  }

  // Stamp verified coach custom claims & founder Firestore flags atomically
  await auth.setCustomUserClaims(request.auth.uid, { role: 'coach', coachId: authz.coachId });
  if (authz.isFounderVerified && (!coachData.isFounder || coachData.subscriptionStatus !== 'active')) {
    await coachRef.update({ isFounder: true, subscriptionStatus: 'active' });
  }

  const data = request.data as {
    name?: string;
    email?: string;
    password?: string;
    position?: string;
    bats?: 'R' | 'L';
    throws?: 'R' | 'L';
    age?: number;
    gradYear?: number;
    height?: string;
    weightLbs?: number;
    goals?: string;
    baselineMaxMph?: number;
    baselineExitVelo?: number;
    baselinePopTimeSec?: number;
    appUrl?: string;
  };

  const name = (data.name || '').trim();
  const email = (data.email || '').trim().toLowerCase();
  const password = data.password || '';
  if (!name || name.length > 80 || !EMAIL_RE.test(email) || password.length < 6 || password.length > 128) {
    throw new HttpsError('invalid-argument', 'Valid name, email, and password (6–128 chars) are required.');
  }

  const age = Number.isFinite(Number(data.age)) ? Math.max(6, Math.min(60, Math.round(Number(data.age)))) : 16;
  const gradYear = Number.isFinite(Number(data.gradYear))
    ? Math.max(2020, Math.min(2045, Math.round(Number(data.gradYear))))
    : 2028;
  const weightLbs = Number.isFinite(Number(data.weightLbs))
    ? Math.max(50, Math.min(350, Math.round(Number(data.weightLbs))))
    : 165;
  const safeAppUrl = validateCheckoutOrigin(data.appUrl, getAllowedOrigins());

  const userRecord = await auth.createUser({
    email,
    password,
    displayName: name,
  });

  const studentId = `stu-${userRecord.uid.slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  const studentDoc = {
    id: studentId,
    coachId: authz.coachId,
    userUid: userRecord.uid,
    email,
    name,
    age,
    gradYear,
    position: (data.position || 'UTIL').trim().slice(0, 40),
    bats: data.bats === 'L' ? 'L' : 'R',
    throws: data.throws === 'L' ? 'L' : 'R',
    height: (data.height || '5\'10"').trim().slice(0, 20),
    weightLbs,
    goals: (data.goals || 'Build repeatable power transfer and hit next milestone tier.').trim().slice(0, 400),
    latestPowerScore: 0,
    latestPowerTier: 'yellow',
    unreadUploads: 0,
    pushEnabled: false,
    fcmTokens: [],
    timezone: coachData.timezone || 'America/New_York',
    updatedAt: nowIso,
  };

  try {
    await auth.setCustomUserClaims(userRecord.uid, {
      role: 'student',
      coachId: authz.coachId,
      studentId,
    });

    const batch = db.batch();
    const stuRef = coachRef.collection('students').doc(studentId);
    batch.set(stuRef, studentDoc);
    batch.set(stuRef.collection('plans').doc('workout'), {
      studentId,
      title: 'Starter Strength & Explosiveness Plan',
      updatedAt: nowIso,
      days: [],
    });
    batch.set(stuRef.collection('plans').doc('nutrition'), {
      studentId,
      updatedAt: nowIso,
      targets: { calories: 2800, proteinG: 160, carbsG: 350, hydrationOz: 100 },
      coachNotes: 'Prioritize protein + hydration daily.',
      meals: [],
      dailyCheckoffs: {},
    });
    batch.set(stuRef.collection('plans').doc('progress'), {
      studentId,
      updatedAt: nowIso,
      baseline: {
        ...(Number.isFinite(Number(data.baselineMaxMph)) ? { maxMph: Number(data.baselineMaxMph) } : {}),
        ...(Number.isFinite(Number(data.baselineExitVelo)) ? { exitVelo: Number(data.baselineExitVelo) } : {}),
        ...(Number.isFinite(Number(data.baselinePopTimeSec)) ? { popTimeSec: Number(data.baselinePopTimeSec) } : {}),
        recordedAt: today,
      },
      metricHistory: [
        {
          id: 'baseline-init',
          date: today,
          ...(Number.isFinite(Number(data.baselineMaxMph)) ? { maxMph: Number(data.baselineMaxMph) } : {}),
          ...(Number.isFinite(Number(data.baselineExitVelo)) ? { exitVelo: Number(data.baselineExitVelo) } : {}),
          ...(Number.isFinite(Number(data.baselinePopTimeSec)) ? { popTimeSec: Number(data.baselinePopTimeSec) } : {}),
          source: 'baseline',
          note: 'Initial Baseline',
        },
      ],
      currentGoal: {
        id: 'goal-t1',
        tierNumber: 1,
        title: 'Tier 1: Foundation & Power Transfer',
        targetSummary: 'Complete 4 incremental thresholds to unlock Tier 2',
        baselineOffsets: { strength: 0, quickness: 0, nutrition: 0 },
        thresholds: [
          { id: 'th-str', label: 'Strength Threshold', category: 'strength', currentValue: 0, targetValue: 3, unit: 'lift checks', completed: false },
          { id: 'th-qck', label: 'Quickness Threshold', category: 'quickness', currentValue: 0, targetValue: 2, unit: 'explosive checks', completed: false },
          { id: 'th-nut', label: 'Nutrition & Strength Threshold', category: 'nutrition_strength', currentValue: 0, targetValue: 3, unit: 'combined checks', completed: false },
          { id: 'th-pwr', label: 'Power Transfer Threshold', category: 'power_transfer', currentValue: 0, targetValue: 80, unit: '% efficiency', completed: false },
        ],
      },
      completedGoals: [],
    });
    batch.set(stuRef.collection('plans').doc('bodycomp'), {
      studentId,
      height: studentDoc.height,
      weightLbs: studentDoc.weightLbs,
      maxLifts: {
        backSquatLbs: 0,
        trapBarDeadliftLbs: 0,
        benchPressLbs: 0,
        bentOverRowLbs: 0,
        overheadPressLbs: 0,
        rotationalPowerLbs: 0,
        gripLbs: 0,
        calfRaiseLbs: 0,
      },
      coachNotes: 'Enter athlete max lifts to generate comparable height/weight muscle indicators.',
      updatedAt: nowIso,
    });
    await batch.commit();
  } catch (err) {
    // Roll back orphaned Auth account if Firestore initialization fails
    await auth.deleteUser(userRecord.uid).catch(() => undefined);
    throw new HttpsError('internal', `Failed to initialize student profile: ${String(err)}`);
  }

  return {
    student: studentDoc,
    credentials: {
      studentId,
      name,
      email,
      password,
      appUrl: safeAppUrl,
    },
  };
});

/**
 * Scheduled Hourly Cloud Function: sends each coach's daily motivational quote
 * as a lock-screen FCM Web Push notification at each student's local morning hour,
 * with per-day deduplication and safe permanent-only token pruning.
 */
export const sendDailyMotivationalQuotes = onSchedule('every 60 minutes', async () => {
  const nowUtc = new Date();
  const coachesSnap = await db.collection('coaches').get();
  const founders = getFounderEmails();

  for (const coachDoc of coachesSnap.docs) {
    try {
      const coach = coachDoc.data() as {
        email: string;
        displayName: string;
        isFounder?: boolean;
        subscriptionStatus?: string;
        defaultQuoteSendHour?: number;
        timezone?: string;
      };
      if (!canCoachProvisionStudents(coach, founders)) continue;

      const sendHour = coach.defaultQuoteSendHour ?? 7;
      const studentsSnap = await coachDoc.ref
        .collection('students')
        .where('pushEnabled', '==', true)
        .get();

      for (const stuDoc of studentsSnap.docs) {
        try {
          const stu = stuDoc.data() as {
            timezone?: string;
            fcmTokens?: string[];
            lastQuoteSentDateKey?: string;
          };
          const tz = stu.timezone || coach.timezone || 'America/New_York';
          const tokens = stu.fcmTokens || [];
          if (!tokens.length || !shouldSendMorningQuoteNow(nowUtc, tz, sendHour)) continue;

          const { dateKey } = getLocalHourAndDateKey(nowUtc, tz);
          if (stu.lastQuoteSentDateKey === dateKey) continue; // per-day dedup

          const customSnap = await coachDoc.ref.collection('dailyQuotes').doc(dateKey).get();
          const quote = resolveDailyQuoteForCoach(
            dateKey,
            customSnap.exists ? (customSnap.data() as { text?: string; author?: string }) : null
          );

          const response = await admin.messaging().sendEachForMulticast({
            tokens,
            notification: {
              title: `Morning Mindset — ${coach.displayName}`,
              body: `“${quote.text}” — ${quote.author}`,
            },
            data: { url: '/', dateKey },
          });

          // Prune ONLY permanent unregistered/invalid tokens; preserve transient outages
          const invalidTokens: string[] = [];
          response.responses.forEach((r, idx) => {
            if (!r.success && isPermanentInvalidTokenError(r.error?.code)) {
              invalidTokens.push(tokens[idx]);
            }
          });

          const updatePayload: Record<string, unknown> = { lastQuoteSentDateKey: dateKey };
          if (invalidTokens.length > 0) {
            updatePayload.fcmTokens = admin.firestore.FieldValue.arrayRemove(...invalidTokens);
          }
          await stuDoc.ref.update(updatePayload);
        } catch (stuErr) {
          console.error(`Failed quote push for student ${stuDoc.id}:`, stuErr);
        }
      }
    } catch (coachErr) {
      console.error(`Failed quote dispatch for coach ${coachDoc.id}:`, coachErr);
    }
  }
});

/**
 * Stripe Checkout Session for expanding coaches purchasing DiamondIQ access.
 */
export const createCoachCheckoutSession = onCall(async (request) => {
  if (!request.auth || request.auth.token.role === 'student') {
    throw new HttpsError('permission-denied', 'Sign in as a coach to manage subscriptions.');
  }
  const stripe = getStripeClient();
  const coachId = request.auth.uid;
  const { pricePlan, origin } = request.data as { pricePlan?: string; origin?: string };
  const priceId =
    pricePlan === 'annual' ? process.env.STRIPE_PRICE_ANNUAL : process.env.STRIPE_PRICE_MONTHLY;
  if (!priceId) {
    throw new HttpsError('failed-precondition', 'Stripe price IDs are not configured.');
  }

  const baseUrl = validateCheckoutOrigin(origin, getAllowedOrigins());
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${baseUrl}/?checkout=success`,
    cancel_url: `${baseUrl}/?checkout=canceled`,
    customer_email: request.auth.token.email as string | undefined,
    metadata: { coachId },
  });

  return { url: session.url || baseUrl };
});

export const createBillingPortalSession = onCall(async (request) => {
  if (!request.auth || request.auth.token.role === 'student') {
    throw new HttpsError('permission-denied', 'Sign in as a coach to manage billing.');
  }
  const stripe = getStripeClient();
  const coachSnap = await db.collection('coaches').doc(request.auth.uid).get();
  const customerId = coachSnap.data()?.stripeCustomerId as string | undefined;
  if (!customerId) {
    throw new HttpsError('failed-precondition', 'No Stripe customer found for this coach.');
  }
  const { origin } = request.data as { origin?: string };
  const portal = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: validateCheckoutOrigin(origin, getAllowedOrigins()),
  });
  return { url: portal.url };
});

/**
 * Stripe Webhook updating coach subscription status & custom claims in real time.
 */
export const stripeWebhook = onRequest(async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !webhookSecret) {
    res.status(400).send('Missing Stripe signature or webhook secret.');
    return;
  }

  const stripe = getStripeClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
  } catch (err) {
    res.status(400).send(`Webhook signature verification failed: ${String(err)}`);
    return;
  }

  if (event.type === 'checkout.session.completed') {
    const checkout = event.data.object as Stripe.Checkout.Session;
    const coachId = checkout.metadata?.coachId;
    if (coachId) {
      let resolvedStatus: 'active' | 'trialing' | 'past_due' = 'active';
      if (checkout.subscription) {
        const sub = await stripe.subscriptions.retrieve(String(checkout.subscription));
        resolvedStatus =
          sub.status === 'trialing' ? 'trialing' : sub.status === 'active' ? 'active' : 'past_due';
      }
      await db.collection('coaches').doc(coachId).set(
        {
          subscriptionStatus: resolvedStatus,
          stripeCustomerId: String(checkout.customer || ''),
          stripeSubscriptionId: String(checkout.subscription || ''),
        },
        { merge: true }
      );
      await auth.setCustomUserClaims(coachId, { role: 'coach', coachId });
    }
  } else if (
    event.type === 'customer.subscription.updated' ||
    event.type === 'customer.subscription.deleted'
  ) {
    const sub = event.data.object as Stripe.Subscription;
    const customerId = String(sub.customer);
    const matches = await db
      .collection('coaches')
      .where('stripeCustomerId', '==', customerId)
      .limit(1)
      .get();
    if (!matches.empty) {
      const status =
        sub.status === 'active' || sub.status === 'trialing'
          ? sub.status
          : sub.status === 'canceled'
            ? 'canceled'
            : 'past_due';
      await matches.docs[0].ref.update({ subscriptionStatus: status });
    }
  } else if (event.type === 'invoice.payment_failed') {
    const inv = event.data.object as Stripe.Invoice;
    const customerId = String(inv.customer || '');
    if (customerId) {
      const matches = await db
        .collection('coaches')
        .where('stripeCustomerId', '==', customerId)
        .limit(1)
        .get();
      if (!matches.empty) {
        await matches.docs[0].ref.update({ subscriptionStatus: 'past_due' });
      }
    }
  }

  res.status(200).json({ received: true });
});
