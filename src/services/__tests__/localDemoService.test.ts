import { beforeEach, describe, expect, it } from 'vitest';
import { LocalDemoService } from '../localDemoService';
import { getMorningQuoteForDate, QUOTE_BANK } from '../../data/quoteBank';

describe('LocalDemoService (Multi-Tenant & Closed Student Provisioning)', () => {
  let service: LocalDemoService;

  beforeEach(() => {
    localStorage.clear();
    service = new LocalDemoService();
  });

  it('rejects unknown student login (no public student signup)', async () => {
    await expect(service.signIn('stranger@example.com', 'password123')).rejects.toThrow(
      /invalid|not found|credentials/i
    );
  });

  it('authenticates Admin Coach with username JohnnyBaseball and rejects wrong password', async () => {
    await expect(service.signIn('JohnnyBaseball', 'WrongPass')).rejects.toThrow(/invalid/i);
    const session = await service.signIn('JohnnyBaseball', 'CarJack1234');
    expect(session.role).toBe('coach');
    expect(session.displayName).toMatch(/Johnny/i);
  });

  it('provisions student credentials as active coach and lets student sign in', async () => {
    await service.signIn('coach@diamondiq.app', 'coach123');

    const { student, credentials } = await service.provisionStudent({
      name: 'Jordan Alvarez',
      email: 'jordan.alvarez@player.com',
      password: 'Swing2026!',
      position: 'C',
      bats: 'R',
      throws: 'R',
      age: 16,
      gradYear: 2028,
    });

    expect(student.name).toBe('Jordan Alvarez');
    expect(credentials.email).toBe('jordan.alvarez@player.com');
    expect(credentials.password).toBe('Swing2026!');

    await service.signOut();
    const session = await service.signIn('jordan.alvarez@player.com', 'Swing2026!');
    expect(session.role).toBe('student');
    expect(session.studentId).toBe(student.id);
  });

  it('isolates multi-coach rosters completely', async () => {
    await service.signIn('coach@diamondiq.app', 'coach123');
    const coach1Students = await service.listStudents();
    expect(coach1Students.length).toBeGreaterThanOrEqual(3);

    await service.signOut();
    await service.registerCoach({
      displayName: 'Coach Morales',
      academyName: 'West Coast Pitching',
      email: 'morales@westcoast.app',
      password: 'CoachPassword1!',
      subscriptionStatus: 'active',
    });

    const coach2Students = await service.listStudents();
    expect(coach2Students).toHaveLength(0);
  });

  it('blocks unsubscribed non-founder coach from provisioning students', async () => {
    await service.registerCoach({
      displayName: 'Coach Trial Expired',
      academyName: 'Lapsed Academy',
      email: 'lapsed@academy.app',
      password: 'CoachPassword1!',
      subscriptionStatus: 'past_due',
    });

    await expect(
      service.provisionStudent({
        name: 'Blocked Player',
        email: 'blocked@player.com',
        password: 'Password1!',
        position: 'P',
        bats: 'R',
        throws: 'R',
        age: 15,
        gradYear: 2029,
      })
    ).rejects.toThrow(/subscription|active/i);
  });

  it('resolves custom morning quote over automatic quote bank', async () => {
    const fallback = getMorningQuoteForDate('2026-12-22', {});
    expect(fallback.customByCoach).toBe(false);
    expect(fallback.text.length).toBeGreaterThan(10);

    await service.signIn('coach@diamondiq.app', 'coach123');
    await service.saveDailyQuote({
      dateKey: '2026-12-22',
      text: 'Attack the fastball and trust your front-side block today.',
      author: 'Coach Johnny',
      customByCoach: true,
      updatedAt: new Date().toISOString(),
    });

    const customMap = await service.getDailyQuotes();
    const resolved = getMorningQuoteForDate('2026-12-22', customMap);
    expect(resolved.customByCoach).toBe(true);
    expect(resolved.text).toBe('Attack the fastball and trust your front-side block today.');

    // Verify philosophical & military leadership quote bank coverage (no generic sports filler)
    const authors = QUOTE_BANK.map((q) => q.author).join(' | ');
    expect(authors).toContain('Marcus Aurelius');
    expect(authors).toContain('Miyamoto Musashi');
    expect(authors).toContain('Alexander the Great');
    expect(authors).toContain('Julius Caesar');
    expect(authors).toContain('Genghis Khan');
    expect(authors).not.toContain('DiamondIQ Mindset');
  });

  it('enforces cross-tenant and cross-student isolation on videos, plans, and updates', async () => {
    // Student Marcus cannot access Caleb's videos, workouts, or updates
    await service.signIn('marcus@diamondiq.app', 'marcus123');
    await expect(service.listVideos('stu-caleb')).rejects.toThrow(/access|denied|unauthorized/i);
    await expect(service.getWorkoutPlan('stu-caleb')).rejects.toThrow(/access|denied|unauthorized/i);
    await expect(service.listUpdates('stu-caleb')).rejects.toThrow(/access|denied|unauthorized/i);

    // Second coach cannot access Coach 1's student sub-resources
    await service.signOut();
    await service.registerCoach({
      displayName: 'Coach Rival',
      academyName: 'Rival Lab',
      email: 'rival@lab.app',
      password: 'Password123!',
      subscriptionStatus: 'active',
    });
    await expect(service.listVideos('stu-marcus')).rejects.toThrow(/access|denied|unauthorized/i);
    await expect(service.getProgressPlan('stu-marcus')).rejects.toThrow(/access|denied|unauthorized/i);
  });

  it('offloads poseFrames into IndexedDB blob rather than storing inline inside localStorage', async () => {
    await service.signIn('coach@diamondiq.app', 'coach123');
    const [existing] = await service.listVideos('stu-marcus');
    const saved = await service.saveVideo('stu-marcus', {
      ...existing,
      id: 'vid-offload-test',
      title: 'Offloaded Pose Clip',
    });
    expect(saved.poseBlobUrl).toMatch(/^idb:\/\/pose\//);

    // Raw localStorage JSON must NOT inline full 36-frame landmark payload for this clip
    const rawState = JSON.parse(localStorage.getItem('diamondiq_demo_state_v1') || '{}');
    const storedClip = rawState.videosByStudent['stu-marcus'].find(
      (v: { id: string }) => v.id === 'vid-offload-test'
    );
    expect(storedClip.poseFrames).toHaveLength(0);

    // Re-reading via listVideos rehydrates full poseFrames cleanly
    const reloaded = (await service.listVideos('stu-marcus')).find((v) => v.id === 'vid-offload-test');
    expect(reloaded?.poseFrames.length).toBeGreaterThanOrEqual(30);
  });
});
