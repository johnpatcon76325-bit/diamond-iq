export interface CoachBillingRecord {
  email: string;
  isFounder?: boolean;
  subscriptionStatus?: string;
}

export interface CallerAuthToken {
  uid: string;
  role?: string;
  coachId?: string;
  email?: string;
  email_verified?: boolean;
}

/**
 * Mirrors the exact 60-quote bank in src/data/quoteBank.ts so lock-screen push
 * notifications always match the in-app MorningQuoteBanner verbatim.
 */
export const SERVER_QUOTE_BANK = [
  { text: 'Champions are built in the quiet reps nobody sees.', author: 'DiamondIQ Mindset' },
  { text: 'Control the controllables: effort, attitude, and preparation.', author: 'Coach Principle' },
  { text: 'Small daily improvements over time produce staggering results.', author: 'Robin Sharma' },
  { text: 'Don’t practice until you get it right. Practice until you can’t get it wrong.', author: 'Baseball Creed' },
  { text: 'Your lower half creates the thunder; your hands simply deliver it.', author: 'Hitting Lab' },
  { text: 'Win the morning, win the workout, win the at-bat.', author: 'DiamondIQ Mindset' },
  { text: 'Confidence comes from preparation you already put in the bank.', author: 'Coach Principle' },
  { text: 'Slow feet don’t eat. Stay athletic from pitch one to the final out.', author: 'Catching Lab' },
  { text: 'Every great pitcher throws with conviction—trust your stuff and attack the zone.', author: 'Pitching Lab' },
  { text: 'Hydrate like an athlete, fuel like a starter, recover like a pro.', author: 'Nutrition Standard' },
  { text: 'You don’t rise to the occasion; you fall to the level of your training.', author: 'Archilochus' },
  { text: 'Be where your feet are. One pitch, one swing, one rep at a time.', author: 'Baseball Creed' },
  { text: 'Hard work beats talent when talent doesn’t work hard.', author: 'Tim Notke' },
  { text: 'Discipline is doing the drill right when you’re tired.', author: 'DiamondIQ Mindset' },
  { text: 'Great hitters are great adjusters—stay curious, not frustrated.', author: 'Hitting Lab' },
  { text: 'Your body language speaks before the ball leaves your hand.', author: 'Coach Principle' },
  { text: 'Stack one clean mechanical rep on top of another today.', author: 'DiamondIQ Mindset' },
  { text: 'Velocity is earned in the weight room and unlocked by clean transfer.', author: 'Pitching Lab' },
  { text: 'A quiet head sees the ball longer and hits it harder.', author: 'Hitting Lab' },
  { text: 'Be the hardest-working player on the field before the first pitch is thrown.', author: 'Baseball Creed' },
  { text: 'Consistency isn’t flashy, it’s undefeated.', author: 'DiamondIQ Mindset' },
  { text: 'Failure in baseball is feedback—read the data, adjust, attack.', author: 'Coach Principle' },
  { text: 'Strong legs finish strong in the seventh inning.', author: 'Strength Lab' },
  { text: 'Catchers set the temperature for the whole dugout—lead with energy.', author: 'Catching Lab' },
  { text: 'Respect the process when the scoreboard isn’t looking.', author: 'DiamondIQ Mindset' },
  { text: 'Stay smooth under pressure; rushed mechanics leak power.', author: 'Biomechanics Note' },
  { text: 'What you eat today becomes your bat speed next month.', author: 'Nutrition Standard' },
  { text: 'Chase mastery, and the numbers will chase you.', author: 'Coach Principle' },
  { text: 'Attack the inner half of the ball and let your hips clear the runway.', author: 'Hitting Lab' },
  { text: 'Own your routine so the big moment feels like Tuesday practice.', author: 'Baseball Creed' },
  { text: 'Every check-off on your lifting sheet is a deposit into next season.', author: 'Strength Lab' },
  { text: 'Compete with yesterday’s version of yourself.', author: 'DiamondIQ Mindset' },
  { text: 'Fast hands start from the ground up.', author: 'Biomechanics Note' },
  { text: 'Poise is power under control.', author: 'Pitching Lab' },
  { text: 'Great teammates bring juice even on sore legs.', author: 'Baseball Creed' },
  { text: 'The game honors those who honor the details.', author: 'Coach Principle' },
  { text: 'Sleep, protein, water, mobility—the four free performance enhancers.', author: 'Nutrition Standard' },
  { text: 'Turn weaknesses into weapons one threshold at a time.', author: 'DiamondIQ Mindset' },
  { text: 'Firm front side, explosive rotation, fearless finish.', author: 'Hitting Lab' },
  { text: 'Receive soft, transfer fast, throw downhill.', author: 'Catching Lab' },
  { text: 'Don’t wait to feel motivated—start moving and motivation catches up.', author: 'Coach Principle' },
  { text: 'The best pitch in baseball is strike one with conviction.', author: 'Pitching Lab' },
  { text: 'Your baseline is just the starting line.', author: 'DiamondIQ Mindset' },
  { text: 'Stay balanced so you can be violent at the exact right millisecond.', author: 'Biomechanics Note' },
  { text: 'Pressure is a privilege—it means you earned the moment.', author: 'Billie Jean King' },
  { text: 'Show up with intent, leave with progress.', author: 'DiamondIQ Mindset' },
  { text: 'Film doesn’t lie; let it make you sharper, not softer.', author: 'Coach Principle' },
  { text: 'Build armor in the weight room so your arm thrives all spring.', author: 'Strength Lab' },
  { text: 'Short memory on misses, sharp focus on the next pitch.', author: 'Baseball Creed' },
  { text: 'Load into your hip, hold the tension, unleash cleanly.', author: 'Hitting Lab' },
  { text: 'Excellence is a daily habit, not a weekend event.', author: 'Aristotle (adapted)' },
  { text: 'Fuel your recovery as seriously as you fuel your training.', author: 'Nutrition Standard' },
  { text: 'Keep your eyes quiet and your feet alive.', author: 'Catching Lab' },
  { text: 'Dominate the boring fundamentals and watch your ceiling rise.', author: 'Coach Principle' },
  { text: 'Today is another chance to add a tenth of a second or an extra MPH.', author: 'DiamondIQ Mindset' },
  { text: 'Energy leaks disappear when your sequence locks in.', author: 'Biomechanics Note' },
  { text: 'Play loose, prepare tight.', author: 'Baseball Creed' },
  { text: 'You are one focused week away from a breakthrough.', author: 'DiamondIQ Mindset' },
  { text: 'Let your work ethic introduce you before your stats do.', author: 'Coach Principle' },
  { text: 'Stay hungry, stay coachable, stay relentless.', author: 'DiamondIQ Mindset' },
];

export function canCoachProvisionStudents(
  coach: CoachBillingRecord | undefined,
  founderEmails: string[]
): boolean {
  if (!coach) return false;
  if (coach.isFounder) return true;
  const normalized = coach.email.trim().toLowerCase();
  if (founderEmails.map((e) => e.trim().toLowerCase()).includes(normalized)) {
    return true;
  }
  return coach.subscriptionStatus === 'active' || coach.subscriptionStatus === 'trialing';
}

/**
 * Strictly authorizes a `provisionStudentAccount` call:
 * 1. Rejects any student token (prevents student -> coach privilege escalation).
 * 2. Requires either verified `role === 'coach'` matching `coachId`, or bootstrapping owner (`!role` -> `coachId = uid`).
 * 3. Evaluates founder bypass ONLY against verified Auth token email (`email_verified === true`), never Firestore email.
 */
export function authorizeCoachProvisionCall(
  token: CallerAuthToken,
  coachDoc: CoachBillingRecord | undefined,
  founderEmails: string[]
): { allowed: boolean; coachId: string; isFounderVerified: boolean; reason?: string } {
  if (!token || !token.uid) {
    return { allowed: false, coachId: '', isFounderVerified: false, reason: 'Unauthenticated.' };
  }
  if (token.role === 'student') {
    return {
      allowed: false,
      coachId: '',
      isFounderVerified: false,
      reason: 'Students cannot provision accounts.',
    };
  }
  if (token.role && token.role !== 'coach') {
    return {
      allowed: false,
      coachId: '',
      isFounderVerified: false,
      reason: 'Invalid role.',
    };
  }

  const coachId = token.role === 'coach' ? token.coachId || token.uid : token.uid;
  if (!coachDoc) {
    return { allowed: false, coachId, isFounderVerified: false, reason: 'Coach profile missing.' };
  }

  const normalizedFounders = founderEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  const tokenEmail = (token.email || '').trim().toLowerCase();
  const isFounderVerified = Boolean(
    coachDoc.isFounder ||
      (token.email_verified === true && tokenEmail && normalizedFounders.includes(tokenEmail))
  );

  const isSubscribed =
    coachDoc.subscriptionStatus === 'active' || coachDoc.subscriptionStatus === 'trialing';

  if (!isFounderVerified && !isSubscribed) {
    return {
      allowed: false,
      coachId,
      isFounderVerified: false,
      reason: 'Active coach subscription required.',
    };
  }

  return { allowed: true, coachId, isFounderVerified };
}

export function isPermanentInvalidTokenError(code?: string): boolean {
  return (
    code === 'messaging/registration-token-not-registered' ||
    code === 'messaging/invalid-registration-token'
  );
}

export function validateCheckoutOrigin(
  requestedOrigin: string | undefined,
  allowedOrigins: string[]
): string {
  const fallback = allowedOrigins[0] || 'https://diamondiq.app';
  if (!requestedOrigin) return fallback;
  const trimmed = requestedOrigin.trim().replace(/\/+$/, '');
  const normalizedAllowed = allowedOrigins.map((o) => o.trim().replace(/\/+$/, ''));
  return normalizedAllowed.includes(trimmed) ? trimmed : fallback;
}

export function getLocalHourAndDateKey(
  nowUtc: Date,
  timeZone: string
): { localHour: number; dateKey: string } {
  const safeTz = timeZone || 'America/New_York';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(nowUtc);

    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    const hourNum = Number(get('hour')) % 24;
    const dateKey = `${get('year')}-${get('month')}-${get('day')}`;
    return { localHour: hourNum, dateKey };
  } catch {
    return {
      localHour: nowUtc.getUTCHours(),
      dateKey: nowUtc.toISOString().slice(0, 10),
    };
  }
}

export function shouldSendMorningQuoteNow(
  nowUtc: Date,
  timeZone: string,
  targetHour = 7
): boolean {
  const { localHour } = getLocalHourAndDateKey(nowUtc, timeZone);
  return localHour === targetHour;
}

export function resolveDailyQuoteForCoach(
  dateKey: string,
  customQuoteDoc: { text?: string; author?: string } | null | undefined
): { text: string; author: string } {
  if (customQuoteDoc && customQuoteDoc.text && customQuoteDoc.text.trim().length > 0) {
    return {
      text: customQuoteDoc.text.trim(),
      author: customQuoteDoc.author?.trim() || 'Your Coach',
    };
  }
  const hash = dateKey
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return SERVER_QUOTE_BANK[hash % SERVER_QUOTE_BANK.length];
}
