import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';
import { LocalDemoService } from '../../services/localDemoService';
import { resetDataServiceForTests } from '../../services/dataService';

async function loginAsAdmin() {
  fireEvent.change(await screen.findByLabelText(/username or email/i), {
    target: { value: 'JohnnyBaseball' },
  });
  fireEvent.change(screen.getByLabelText(/password/i), {
    target: { value: 'CarJack1234' },
  });
  fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
}

describe('DiamondIQ End-to-End Coach & Student Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDataServiceForTests(new LocalDemoService());
  });

  it('shows locked login form with no public student signup and no open Demo Coach bypass', async () => {
    render(<App />);
    expect(await screen.findByLabelText(/username or email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /for coaches — get access/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /student sign up/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /demo coach/i })).not.toBeInTheDocument();
  });

  it('lets Admin Coach sign in with JohnnyBaseball, provision a student login, and view all 8 student tabs', async () => {
    render(<App />);
    await loginAsAdmin();

    const addBtn = await screen.findByRole('button', { name: /add student/i });
    fireEvent.click(addBtn);

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. tyler brooks/i), {
      target: { value: 'Tyler Brooks' },
    });
    fireEvent.change(screen.getByPlaceholderText(/student@email\.com/i), {
      target: { value: 'tyler@player.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/assign initial password/i), {
      target: { value: 'Fastball99!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create student login/i }));

    const emailMatches = await screen.findAllByText(/tyler@player\.com/i);
    expect(emailMatches.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Fastball99!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open tyler brooks/i }));

    for (const label of [
      'Video',
      'Deep Analysis',
      'Pro Compare',
      'Body Comp',
      'Workouts',
      'Nutrition',
      'Progress',
      'Updates',
      'Profile',
    ]) {
      expect(await screen.findByRole('tab', { name: new RegExp(label, 'i') })).toBeInTheDocument();
    }
  });

  it('automatically updates Progress pie percentage when a workout check-off is completed', async () => {
    render(<App />);
    fireEvent.change(await screen.findByLabelText(/username or email/i), {
      target: { value: 'marcus@diamondiq.app' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'marcus123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    fireEvent.click(await screen.findByRole('tab', { name: /progress/i }));
    const beforePctText = (await screen.findByTestId('progress-pie-pct')).textContent ?? '0%';
    const beforePct = parseInt(beforePctText, 10);

    fireEvent.click(screen.getByRole('tab', { name: /workouts/i }));
    const uncheckedBtns = await screen.findAllByRole('button', { name: /mark done today/i });
    expect(uncheckedBtns.length).toBeGreaterThan(0);
    fireEvent.click(uncheckedBtns[0]);

    fireEvent.click(screen.getByRole('tab', { name: /progress/i }));
    await waitFor(() => {
      const afterPct = parseInt(screen.getByTestId('progress-pie-pct').textContent ?? '0%', 10);
      expect(afterPct).toBeGreaterThan(beforePct);
    });
  });

  it('persists new baseline without stale-closure overwrite and resets state on sign out', async () => {
    render(<App />);
    await loginAsAdmin();
    fireEvent.click((await screen.findAllByRole('button', { name: /open workspace/i }))[0]);

    fireEvent.click(await screen.findByRole('tab', { name: /progress/i }));
    fireEvent.click(await screen.findByRole('button', { name: /log metric \/ baseline/i }));

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 90\.2/i), { target: { value: '91.5' } });
    fireEvent.click(screen.getByLabelText(/set as new baseline/i));
    fireEvent.click(screen.getByRole('button', { name: /save reading/i }));

    await waitFor(() => {
      expect(screen.getByText(/Base:\s*91\.5 MPH/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    fireEvent.change(await screen.findByLabelText(/username or email/i), {
      target: { value: 'caleb@diamondiq.app' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'caleb123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByText(/Caleb Vance/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /video/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens Deep Analysis directly into manual drawing & voiceover studio and renders 7-day hybrid workout calendar', async () => {
    render(<App />);
    await loginAsAdmin();
    fireEvent.click((await screen.findAllByRole('button', { name: /open workspace/i }))[0]);

    // Deep Analysis: manual drawing & voiceover studio (no 3D hologram)
    fireEvent.click(await screen.findByRole('tab', { name: /deep analysis/i }));
    expect(await screen.findByText(/Coach Film Breakdown & Telestrator/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /record voiceover/i })).toBeInTheDocument();
    expect(screen.getByTitle('Arrow')).toBeInTheDocument();
    expect(screen.getByTitle('Box')).toBeInTheDocument();
    expect(screen.queryByText(/3D Holo Athlete/i)).not.toBeInTheDocument();

    // Workouts: 7-day weekly calendar with Wednesday Eye & Reflex, Friday Walk Through Nature, global theories (no lift pictures)
    fireEvent.click(screen.getByRole('tab', { name: /workouts/i }));
    expect(await screen.findByText(/Weekly Calendar Schedule/i)).toBeInTheDocument();
    expect(screen.getByText(/Colored Ball Wall-Reaction Toss/i)).toBeInTheDocument();
    expect(screen.getByText(/Small Ping-Pong Ball Wall Rebound Tracking/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Walk Through Nature/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Turkish Get-Up/i)).toBeInTheDocument();
    expect(screen.getByText(/Japanese Shiko/i)).toBeInTheDocument();
    expect(screen.getByText(/Russian Contrast Complex/i)).toBeInTheDocument();
    expect(screen.queryByAltText(/3-frame realistic/i)).not.toBeInTheDocument();

    // Pro Compare: real pro player video comparison + batch Admin Pro Swing Database
    fireEvent.click(screen.getByRole('tab', { name: /pro compare/i }));
    expect(await screen.findByText(/Pro Video Comparison Lab/i)).toBeInTheDocument();
    expect(screen.getByText(/Admin Pro Swing Database/i)).toBeInTheDocument();
    expect(screen.getByText(/Upload Pro Videos \(Batch\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /video overlay/i })).toBeInTheDocument();

    // Video tab: delete current clip while preserving other saved clips
    fireEvent.click(screen.getByRole('tab', { name: /^video$/i }));
    const deleteBtn = await screen.findByRole('button', { name: /delete video/i });
    fireEvent.click(deleteBtn);
    fireEvent.click(await screen.findByRole('button', { name: /confirm delete\?/i }));
    expect(await screen.findByText(/All other clips remain saved/i)).toBeInTheDocument();
  });
});
