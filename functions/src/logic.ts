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
 * Mirrors the exact 60-quote philosophical & military leadership bank in src/data/quoteBank.ts
 * (Marcus Aurelius, Miyamoto Musashi, Alexander the Great, Julius Caesar, Genghis Khan, Sun Tzu, Seneca, Epictetus)
 * so lock-screen push notifications always match the in-app MorningQuoteBanner verbatim.
 */
export const SERVER_QUOTE_BANK = [
  { text: 'You have power over your mind—not outside events. Realize this, and you will find strength.', author: 'Marcus Aurelius · Meditations' },
  { text: 'The impediment to action advances action. What stands in the way becomes the way.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Waste no more time arguing about what a good man should be. Be one.', author: 'Marcus Aurelius · Meditations' },
  { text: 'At dawn, when you have trouble getting out of bed, tell yourself: I have to go to work—as a human being.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Concentrate every minute like a Roman—like a man—on doing what is in front of you with precise and genuine seriousness.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Very little is needed to make a happy life; it is all within yourself, in your way of thinking.', author: 'Marcus Aurelius · Meditations' },
  { text: 'If it is not right, do not do it; if it is not true, do not say it.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Never let the future disturb you. You will meet it, if you have to, with the same weapons of reason which today arm you against the present.', author: 'Marcus Aurelius · Meditations' },
  { text: 'The soul becomes dyed with the color of its thoughts.', author: 'Marcus Aurelius · Meditations' },
  { text: 'How much more grievous are the consequences of anger than the causes of it.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Be like the rocky headland on which the waves constantly break. It stands firm, and round it the seething waters are laid to rest.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Do every act of your life as though it were the very last act of your life.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Dwell on the beauty of life. Watch the stars, and see yourself running with them.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Reject your sense of injury and the injury itself disappears.', author: 'Marcus Aurelius · Meditations' },
  { text: 'Objective judgment, now, at this very moment. Unselfish action, now, at this very moment.', author: 'Marcus Aurelius · Meditations' },
  { text: 'There is nothing outside of yourself that can ever enable you to get better, stronger, richer, quicker, or smarter. Everything is within.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Today is victory over yourself of yesterday; tomorrow is your victory over lesser men.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'You must understand that there is more than one path to the top of the mountain.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Step by step walk the thousand-mile road.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Perceive that which cannot be seen with the eye.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Do nothing that is of no use.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'Get beyond love and grief: exist for the good of Man.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'In battle, if you make your opponent flinch, you have already won.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'If you know the Way broadly, you will see it in everything.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Think lightly of yourself and deeply of the world.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'It is difficult to understand the universe if you only study one planet.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Do not regret what you have done. Learn from it and move forward with a clear spirit.', author: 'Miyamoto Musashi · Dokkōdō' },
  { text: 'Become acquainted with every art; know the ways of all professions.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'From one thing, know ten thousand things.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'Fix your spirit firmly; never let your posture or calm be shaken in the midst of chaos.', author: 'Miyamoto Musashi · The Book of Five Rings' },
  { text: 'There is nothing impossible to him who will try.', author: 'Alexander the Great' },
  { text: 'Remember, upon the conduct of each depends the fate of all.', author: 'Alexander the Great' },
  { text: 'I am not afraid of an army of lions led by a sheep; I am afraid of an army of sheep led by a lion.', author: 'Alexander the Great' },
  { text: 'Through every generation of the human race there has been a constant war, a war with fear. Those who have the courage to conquer it are made free.', author: 'Alexander the Great' },
  { text: 'In the end, when it is over, all that matters is what you have done.', author: 'Alexander the Great' },
  { text: 'Toil and risk are the price of glory, but it is a lovely thing to live with courage.', author: 'Alexander the Great' },
  { text: 'Experience is the teacher of all things.', author: 'Julius Caesar · Commentarii de Bello Civili' },
  { text: 'Cowards die many times before their actual deaths; the valiant never taste of death but once.', author: 'Julius Caesar' },
  { text: 'Fortune, which has a great deal of power in other matters, can bring about great changes in a situation through very slight forces.', author: 'Julius Caesar' },
  { text: 'In war, events of importance are the result of trivial causes.', author: 'Julius Caesar · Gallic Wars' },
  { text: 'It is easier to find men who will volunteer to die than to find those who are willing to endure pain with patience.', author: 'Julius Caesar' },
  { text: 'The die is cast—commit fully once the decision is made.', author: 'Julius Caesar · Crossing the Rubicon' },
  { text: 'If you are afraid—do not do it. If you are doing it—do not be afraid.', author: 'Genghis Khan' },
  { text: 'A leader can never be happy until his people are happy.', author: 'Genghis Khan' },
  { text: 'Even when a friend does something you do not like, he continues to be your friend—loyalty holds an army together.', author: 'Genghis Khan' },
  { text: 'Conquering the world on horseback is easy; it is dismounting and governing that is hard.', author: 'Genghis Khan' },
  { text: 'An action committed in anger is an action doomed to failure.', author: 'Genghis Khan' },
  { text: 'Strength is forged through hardship; a disciplined mind turns harsh terrain into an advantage.', author: 'Genghis Khan' },
  { text: 'Victorious warriors win first and then go to war, while defeated warriors go to war first and then seek to win.', author: 'Sun Tzu · The Art of War' },
  { text: 'In the midst of chaos, there is also opportunity.', author: 'Sun Tzu · The Art of War' },
  { text: 'Know yourself and you will win all battles.', author: 'Sun Tzu · The Art of War' },
  { text: 'We will either find a way, or make one.', author: 'Hannibal Barca' },
  { text: 'We suffer more often in imagination than in reality.', author: 'Seneca · Letters from a Stoic' },
  { text: 'Difficulties strengthen the mind, as labor does the body.', author: 'Seneca · Letters from a Stoic' },
  { text: 'Luck is what happens when preparation meets opportunity.', author: 'Seneca' },
  { text: 'First say to yourself what you would be; and then do what you have to do.', author: 'Epictetus · Discourses' },
  { text: 'No man is free who is not master of himself.', author: 'Epictetus · Discourses' },
  { text: 'It is not what happens to you, but how you react to it that matters.', author: 'Epictetus · Enchiridion' },
  { text: 'Victory belongs to the most persevering.', author: 'Napoleon Bonaparte' },
  { text: 'Accept the challenges so that you can feel the exhilaration of victory.', author: 'Gen. George S. Patton' },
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
