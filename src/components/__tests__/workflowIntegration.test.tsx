import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';
import { LocalDemoService } from '../../services/localDemoService';
import { resetDataServiceForTests } from '../../services/dataService';

describe('DiamondIQ End-to-End Coach & Student Workflows', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDataServiceForTests(new LocalDemoService());
  });

  it('shows closed login form with no public student self-registration', async () => {
    render(<App />);
    expect(await screen.findByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /for coaches — get access/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /student sign up/i })).not.toBeInTheDocument();
  });

  it('lets coach provision a student login, copy credentials, and view all 8 student tabs', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /demo coach/i }));

    // Coach Dashboard renders roster + Add Student button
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

    // Credentials card appears for coach to send
    const emailMatches = await screen.findAllByText(/tyler@player\.com/i);
    expect(emailMatches.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Fastball99!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open tyler brooks/i }));

    // All 8 tabs present inside student workspace
    for (const label of [
      'Video',
      'Deep Analysis',
      'Pro Compare',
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
    // Sign in directly as Marcus Rivera (demo hitter)
    fireEvent.click(await screen.findByRole('button', { name: /demo hitter/i }));

    // Check initial Progress pie %
    fireEvent.click(await screen.findByRole('tab', { name: /progress/i }));
    const beforePctText = (await screen.findByTestId('progress-pie-pct')).textContent ?? '0%';
    const beforePct = parseInt(beforePctText, 10);

    // Go to Workouts and check off an unchecked exercise
    fireEvent.click(screen.getByRole('tab', { name: /workouts/i }));
    const uncheckedBtns = await screen.findAllByRole('button', { name: /mark done today/i });
    expect(uncheckedBtns.length).toBeGreaterThan(0);
    fireEvent.click(uncheckedBtns[0]);

    // Return to Progress tab and verify pie percentage increased automatically
    fireEvent.click(screen.getByRole('tab', { name: /progress/i }));
    await waitFor(() => {
      const afterPct = parseInt(screen.getByTestId('progress-pie-pct').textContent ?? '0%', 10);
      expect(afterPct).toBeGreaterThan(beforePct);
    });
  });

  it('persists new baseline without stale-closure overwrite and resets state on sign out', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /demo coach/i }));
    fireEvent.click((await screen.findAllByRole('button', { name: /open workspace/i }))[0]);

    fireEvent.click(await screen.findByRole('tab', { name: /progress/i }));
    fireEvent.click(await screen.findByRole('button', { name: /log metric \/ baseline/i }));

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 90\.2/i), { target: { value: '91.5' } });
    fireEvent.click(screen.getByLabelText(/set as new baseline/i));
    fireEvent.click(screen.getByRole('button', { name: /save reading/i }));

    await waitFor(() => {
      expect(screen.getByText(/Base:\s*91\.5 MPH/i)).toBeInTheDocument();
    });

    // Sign out and sign back in as Caleb -> must not leak Marcus's tab/state
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    fireEvent.click(await screen.findByRole('button', { name: /demo pitcher/i }));
    expect(await screen.findByText(/Caleb Vance/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /video/i })).toHaveAttribute('aria-selected', 'true');
  });
});
