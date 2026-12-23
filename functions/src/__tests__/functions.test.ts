import { describe, expect, it } from 'vitest';
import {
  authorizeCoachProvisionCall,
  canCoachProvisionStudents,
  isPermanentInvalidTokenError,
  resolveDailyQuoteForCoach,
  SERVER_QUOTE_BANK,
  shouldSendMorningQuoteNow,
  validateCheckoutOrigin,
} from '../logic.js';

describe('Firebase Cloud Functions Backend Logic', () => {
  it('allows founder or active/trialing coaches and blocks past_due/canceled coaches', () => {
    expect(
      canCoachProvisionStudents(
        { email: 'founder@diamondiq.app', isFounder: true, subscriptionStatus: 'past_due' },
        []
      )
    ).toBe(true);

    expect(
      canCoachProvisionStudents(
        { email: 'owner@coach.com', isFounder: false, subscriptionStatus: 'past_due' },
        ['owner@coach.com']
      )
    ).toBe(true);

    expect(
      canCoachProvisionStudents(
        { email: 'paid@coach.com', isFounder: false, subscriptionStatus: 'active' },
        []
      )
    ).toBe(true);

    expect(
      canCoachProvisionStudents(
        { email: 'lapsed@coach.com', isFounder: false, subscriptionStatus: 'past_due' },
        []
      )
    ).toBe(false);

    expect(
      canCoachProvisionStudents(
        { email: 'canceled@coach.com', isFounder: false, subscriptionStatus: 'canceled' },
        []
      )
    ).toBe(false);
  });

  it('rejects student calling provisionStudentAccount and blocks forged Firestore founder email', () => {
    // Student under an active founder coach MUST be rejected (prevents privilege escalation!)
    const studentAttempt = authorizeCoachProvisionCall(
      { uid: 'stu-uid', role: 'student', coachId: 'coach-1', email: 'kid@player.com', email_verified: true },
      { email: 'founder@diamondiq.app', isFounder: true, subscriptionStatus: 'active' },
      ['founder@diamondiq.app']
    );
    expect(studentAttempt.allowed).toBe(false);

    // Unsubscribed coach who spoofs coachDoc.email to founder email MUST be rejected
    const spoofAttempt = authorizeCoachProvisionCall(
      { uid: 'coach-2', role: 'coach', coachId: 'coach-2', email: 'attacker@evil.com', email_verified: true },
      { email: 'founder@diamondiq.app', isFounder: false, subscriptionStatus: 'past_due' },
      ['founder@diamondiq.app']
    );
    expect(spoofAttempt.allowed).toBe(false);

    // Real verified founder bootstrapping before claims settle MUST be allowed & marked founder
    const realFounder = authorizeCoachProvisionCall(
      { uid: 'founder-uid', email: 'founder@diamondiq.app', email_verified: true },
      { email: 'founder@diamondiq.app', isFounder: false, subscriptionStatus: 'past_due' },
      ['founder@diamondiq.app']
    );
    expect(realFounder.allowed).toBe(true);
    expect(realFounder.isFounderVerified).toBe(true);
    expect(realFounder.coachId).toBe('founder-uid');
  });

  it('prunes only permanent invalid FCM token errors and preserves transient errors', () => {
    expect(isPermanentInvalidTokenError('messaging/registration-token-not-registered')).toBe(true);
    expect(isPermanentInvalidTokenError('messaging/invalid-registration-token')).toBe(true);
    expect(isPermanentInvalidTokenError('messaging/internal-error')).toBe(false);
    expect(isPermanentInvalidTokenError('messaging/server-unavailable')).toBe(false);
  });

  it('validates checkout origin against allowlist to prevent open redirects', () => {
    expect(validateCheckoutOrigin('https://diamondiq.app', ['https://diamondiq.app'])).toBe(
      'https://diamondiq.app'
    );
    expect(validateCheckoutOrigin('https://evil.phish.com', ['https://diamondiq.app'])).toBe(
      'https://diamondiq.app'
    );
  });

  it('matches student local morning push hour accurately across US timezones', () => {
    const utcMorningEast = new Date('2026-12-22T12:15:00.000Z');
    expect(shouldSendMorningQuoteNow(utcMorningEast, 'America/New_York', 7)).toBe(true);
    expect(shouldSendMorningQuoteNow(utcMorningEast, 'America/Chicago', 7)).toBe(false);
    expect(shouldSendMorningQuoteNow(utcMorningEast, 'America/Los_Angeles', 7)).toBe(false);

    const utcMorningWest = new Date('2026-12-22T15:10:00.000Z');
    expect(shouldSendMorningQuoteNow(utcMorningWest, 'America/Los_Angeles', 7)).toBe(true);
  });

  it('resolves coach custom daily quote or rotates deterministically from full 60-quote bank', () => {
    expect(SERVER_QUOTE_BANK.length).toBeGreaterThanOrEqual(60);
    const custom = resolveDailyQuoteForCoach('2026-12-22', {
      text: 'Win the first pitch every inning today.',
      author: 'Coach Johnny',
    });
    expect(custom.text).toBe('Win the first pitch every inning today.');

    const fallback = resolveDailyQuoteForCoach('2026-12-22', null);
    expect(fallback.text.length).toBeGreaterThan(10);
    expect(fallback.author.length).toBeGreaterThan(2);
  });
});
