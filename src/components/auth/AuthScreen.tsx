import React, { useState } from 'react';
import { Activity, CreditCard, Lock, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import type { RegisterCoachInput } from '../../services/dataService';

interface AuthScreenProps {
  isDemoMode: boolean;
  onSignIn: (email: string, password: string) => Promise<void>;
  onRegisterCoach: (input: RegisterCoachInput) => Promise<void>;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  isDemoMode,
  onSignIn,
  onRegisterCoach,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showCoachSignup, setShowCoachSignup] = useState(false);
  const [coachName, setCoachName] = useState('');
  const [academyName, setAcademyName] = useState('');
  const [coachEmail, setCoachEmail] = useState('');
  const [coachPassword, setCoachPassword] = useState('');
  const [plan, setPlan] = useState<'monthly' | 'annual'>('monthly');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSignIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleCoachSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onRegisterCoach({
        displayName: coachName,
        academyName,
        email: coachEmail,
        password: coachPassword,
        pricePlan: plan,
        subscriptionStatus: isDemoMode ? 'active' : 'past_due',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create coach account.');
    } finally {
      setBusy(false);
    }
  };

  const quickDemo = async (demoEmail: string, demoPass: string) => {
    setError(null);
    setBusy(true);
    try {
      await onSignIn(demoEmail, demoPass);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-[#050914] relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(0, 229, 255, 0.16), transparent 55%), radial-gradient(circle at 80% 80%, rgba(34, 197, 94, 0.08), transparent 45%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 shadow-lg shadow-cyan-500/20">
            <Activity className="w-7 h-7 text-cyan-300" />
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white hud-glow-text">
            Diamond<span className="text-cyan-400">IQ</span>
          </h1>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Baseball Hitting, Pitching & Catching S-Pen Video Lab · Real-Time Holographic Biomechanics · Virtual Coaching
          </p>
        </div>

        {!showCoachSignup ? (
          <form onSubmit={handleLogin} className="hud-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400" />
                Coach & Student Sign In
              </h2>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
                Invite-Only Roster
              </span>
            </div>

            <p className="text-xs text-slate-400">
              Students & parents: enter the login email and password sent by your coach.
            </p>

            {error && (
              <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="login-email" className="text-xs font-semibold text-slate-300 block mb-1">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="text-xs font-semibold text-slate-300 block mb-1">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold py-2.5 text-sm shadow-lg shadow-cyan-500/20 transition disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400">Are you a baseball coach?</span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setShowCoachSignup(true);
                }}
                className="text-xs font-bold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
              >
                <CreditCard className="w-3.5 h-3.5" />
                For Coaches — Get Access
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCoachSignup} className="hud-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Coach Workspace & Access Plan
              </h2>
              <button
                type="button"
                onClick={() => setShowCoachSignup(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Back to Login
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Launch your own private multi-student roster, holographic Deep Analysis lab, S-Pen video studio, and automated morning quote push notifications.
            </p>

            {error && (
              <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPlan('monthly')}
                className={`rounded-xl border p-3 text-left transition ${
                  plan === 'monthly'
                    ? 'bg-cyan-500/15 border-cyan-400 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <div className="text-xs font-bold">Coach Pro Monthly</div>
                <div className="text-lg font-black text-cyan-300">$39/mo</div>
              </button>
              <button
                type="button"
                onClick={() => setPlan('annual')}
                className={`rounded-xl border p-3 text-left transition ${
                  plan === 'annual'
                    ? 'bg-emerald-500/15 border-emerald-400 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <div className="text-xs font-bold">Coach Pro Annual</div>
                <div className="text-lg font-black text-emerald-300">$349/yr</div>
              </button>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                required
                value={coachName}
                onChange={(e) => setCoachName(e.target.value)}
                placeholder="Coach Name (e.g. Coach Miller)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
              <input
                type="text"
                required
                value={academyName}
                onChange={(e) => setAcademyName(e.target.value)}
                placeholder="Academy / Team Name"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
              <input
                type="email"
                required
                value={coachEmail}
                onChange={(e) => setCoachEmail(e.target.value)}
                placeholder="Coach Email"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
              <input
                type="password"
                required
                minLength={6}
                value={coachPassword}
                onChange={(e) => setCoachPassword(e.target.value)}
                placeholder="Create Password (6+ chars)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-2.5 text-sm transition"
            >
              {isDemoMode ? 'Activate Coach Workspace (Demo)' : `Continue to Stripe (${plan})`}
            </button>
          </form>
        )}

        {/* Instant One-Tap Demo Launchers (shown only when running in Local Demo Mode) */}
        {isDemoMode && (
          <div className="hud-panel rounded-2xl p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Instant Local Demo Mode (No Cloud Keys Needed Yet)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => quickDemo('coach@diamondiq.app', 'coach123')}
                className="rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 px-3 py-2 text-xs font-bold text-cyan-100 inline-flex items-center justify-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Demo Coach
              </button>
              <button
                type="button"
                onClick={() => quickDemo('marcus@diamondiq.app', 'marcus123')}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                Demo Hitter (Marcus)
              </button>
              <button
                type="button"
                onClick={() => quickDemo('caleb@diamondiq.app', 'caleb123')}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                Demo Pitcher (Caleb)
              </button>
              <button
                type="button"
                onClick={() => quickDemo('devon@diamondiq.app', 'devon123')}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                Demo Catcher (Devon)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
