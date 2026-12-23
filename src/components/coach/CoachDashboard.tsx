import React, { useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  CreditCard,
  KeyRound,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import type {
  CoachProfile,
  DailyQuote,
  Handedness,
  ProvisionedCredentials,
  StudentProfile,
} from '../../types/domain';
import { formatLocalDateKey, getMorningQuoteForDate } from '../../data/quoteBank';
import type { ProvisionStudentInput } from '../../services/dataService';
import { POWER_TIER_COLORS } from '../hologram/hologramUtils';

interface CoachDashboardProps {
  coach: CoachProfile;
  students: StudentProfile[];
  dailyQuotes: Record<string, DailyQuote>;
  onSelectStudent: (student: StudentProfile, initialTab?: 'video' | 'deep-analysis') => void;
  onProvisionStudent: (input: ProvisionStudentInput) => Promise<{
    student: StudentProfile;
    credentials: ProvisionedCredentials;
  }>;
  onSaveDailyQuote: (quote: DailyQuote) => Promise<void>;
  onUpdateSendHour: (hour: number) => Promise<void>;
  onActivateBilling: (plan: 'monthly' | 'annual') => Promise<void>;
  onOpenBillingPortal: () => Promise<void>;
}

function generateStrongPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(14);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export const CoachDashboard: React.FC<CoachDashboardProps> = ({
  coach,
  students,
  dailyQuotes,
  onSelectStudent,
  onProvisionStudent,
  onSaveDailyQuote,
  onUpdateSendHour,
  onActivateBilling,
  onOpenBillingPortal,
}) => {
  const today = formatLocalDateKey();
  const [quoteDateKey, setQuoteDateKey] = useState(today);
  const activeQuote = getMorningQuoteForDate(quoteDateKey, dailyQuotes);

  const [quoteText, setQuoteText] = useState(activeQuote.text);
  const [quoteAuthor, setQuoteAuthor] = useState(activeQuote.author);
  const [quoteSavedToast, setQuoteSavedToast] = useState(false);

  React.useEffect(() => {
    const resolved = getMorningQuoteForDate(quoteDateKey, dailyQuotes);
    setQuoteText(resolved.text);
    setQuoteAuthor(resolved.author);
  }, [quoteDateKey, dailyQuotes]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [position, setPosition] = useState('SS');
  const [bats, setBats] = useState<Handedness>('R');
  const [throwsHand, setThrowsHand] = useState<Handedness>('R');
  const [age, setAge] = useState('16');
  const [gradYear, setGradYear] = useState('2028');
  const [baselineMph, setBaselineMph] = useState('');
  const [baselineExit, setBaselineExit] = useState('');
  const [baselinePop, setBaselinePop] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{
    student: StudentProfile;
    credentials: ProvisionedCredentials;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const isSubscriptionActive =
    coach.isFounder ||
    coach.subscriptionStatus === 'active' ||
    coach.subscriptionStatus === 'trialing';

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteText.trim()) return;
    await onSaveDailyQuote({
      dateKey: quoteDateKey,
      text: quoteText.trim(),
      author: quoteAuthor.trim() || coach.displayName,
      customByCoach: true,
      updatedAt: new Date().toISOString(),
    });
    setQuoteSavedToast(true);
    setTimeout(() => setQuoteSavedToast(false), 2500);
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const res = await onProvisionStudent({
        name,
        email,
        password,
        position,
        bats,
        throws: throwsHand,
        age: Number(age) || 16,
        gradYear: Number(gradYear) || 2028,
        baselineMaxMph: baselineMph ? Number(baselineMph) : undefined,
        baselineExitVelo: baselineExit ? Number(baselineExit) : undefined,
        baselinePopTimeSec: baselinePop ? Number(baselinePop) : undefined,
      });
      setCreatedCreds(res);
      setName('');
      setEmail('');
      setPassword('');
      setBaselineMph('');
      setBaselineExit('');
      setBaselinePop('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create student login.');
    }
  };

  const copyCredentials = async () => {
    if (!createdCreds) return;
    const c = createdCreds.credentials;
    const text = `Welcome to ${coach.academyName} on DiamondIQ!\nApp Link: ${c.appUrl}\nLogin Email: ${c.email}\nPassword: ${c.password}`;
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Subscription Gate Notice (for expanding paid coaches if inactive) */}
      {!isSubscriptionActive && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-amber-200 flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              Activate Coach Subscription to Provision Students
            </div>
            <p className="text-xs text-amber-100/80">
              Your coach workspace is paused ({coach.subscriptionStatus}). Unlock unlimited holographic analysis and student logins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onActivateBilling('monthly')}
              className="rounded-xl bg-amber-400 text-slate-950 font-extrabold px-4 py-2 text-xs hover:bg-amber-300"
            >
              Monthly ($39/mo)
            </button>
            <button
              type="button"
              onClick={() => onActivateBilling('annual')}
              className="rounded-xl bg-emerald-400 text-slate-950 font-extrabold px-4 py-2 text-xs hover:bg-emerald-300"
            >
              Annual ($349/yr)
            </button>
          </div>
        </div>
      )}

      {/* Top Row: Morning Lock-Screen Motivational Quote Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSaveQuote} className="lg:col-span-8 hud-panel rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Daily Morning Motivational Quote
              </h2>
              <p className="text-xs text-slate-400">
                Pushes directly to opted-in students’ phone lock screens each morning + appears at the top of their app.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                aria-label="Quote date"
                value={quoteDateKey}
                onChange={(e) => setQuoteDateKey(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
              />
              <Bell className="w-3.5 h-3.5 text-cyan-400" />
              <select
                value={coach.defaultQuoteSendHour}
                onChange={(e) => onUpdateSendHour(Number(e.target.value))}
                className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
              >
                {[6, 7, 8, 9].map((h) => (
                  <option key={h} value={h}>
                    {h}:00 AM Local
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            rows={2}
            value={quoteText}
            onChange={(e) => setQuoteText(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
            placeholder="Write today's mindset message for your roster..."
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={quoteAuthor}
              onChange={(e) => setQuoteAuthor(e.target.value)}
              placeholder="Author / Coach Signature"
              className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-200 w-56"
            />
            <div className="flex items-center gap-2">
              {quoteSavedToast && (
                <span className="text-xs font-semibold text-emerald-300">Saved & queued for roster!</span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-4 py-2 text-xs transition"
              >
                <Send className="w-3.5 h-3.5" />
                Save Today’s Quote
              </button>
            </div>
          </div>
        </form>

        {/* Lock-Screen Push Notification Live Preview */}
        <div className="lg:col-span-4 hud-panel rounded-2xl p-5 flex flex-col justify-between space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
            Student Lock-Screen Preview
          </div>
          <div className="rounded-2xl bg-slate-950/95 border border-slate-700/80 p-3.5 shadow-xl space-y-1">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span className="font-bold text-cyan-300">DIAMONDIQ</span>
              <span>{coach.defaultQuoteSendHour}:00 AM</span>
            </div>
            <div className="text-xs font-bold text-white">Morning Mindset — {coach.displayName}</div>
            <p className="text-xs text-slate-300 leading-snug">“{quoteText}”</p>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
            <span>Plan: {coach.isFounder ? 'Founder Unlimited' : `Coach Pro (${coach.subscriptionStatus})`}</span>
            {!coach.isFounder && (
              <button
                type="button"
                onClick={onOpenBillingPortal}
                className="text-cyan-300 hover:text-cyan-200 font-semibold underline"
              >
                Manage Billing
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Roster Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            {coach.academyName} — Athlete Roster
          </h2>
          <p className="text-xs text-slate-400">
            Click any student to open their Video, Deep Analysis Hologram, Pro Compare, Workouts, Nutrition & Progress tabs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreatedCreds(null);
            setShowAddModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-4 py-2.5 text-sm shadow-lg shadow-cyan-500/20 transition"
        >
          <UserPlus className="w-4 h-4" />
          Add Student (Create Login)
        </button>
      </div>

      {/* Roster Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {students.map((stu) => {
          const tier = POWER_TIER_COLORS[stu.latestPowerTier];
          return (
            <div
              key={stu.id}
              className="hud-panel rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-cyan-400/50 transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{stu.name}</h3>
                    {stu.unreadUploads > 0 && (
                      <span className="rounded-full bg-rose-500/20 border border-rose-400/50 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        {stu.unreadUploads} New Clip
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {stu.position} · Bats {stu.bats} / Throws {stu.throws} · Class of {stu.gradYear}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">{stu.email}</div>
                </div>

                <div className={`rounded-xl border px-2.5 py-1.5 text-right ${tier.bgClass}`}>
                  <div className="text-[10px] uppercase text-slate-300 font-semibold">Power</div>
                  <div className={`text-sm font-black font-mono ${tier.textClass}`}>
                    {stu.latestPowerScore > 0 ? `${stu.latestPowerScore}%` : 'NEW'}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300 line-clamp-2">{stu.goals}</p>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => onSelectStudent(stu, 'video')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 py-2 text-xs font-bold text-cyan-100 transition"
                >
                  <Video className="w-3.5 h-3.5" />
                  Open Workspace
                </button>
                <button
                  type="button"
                  onClick={() => onSelectStudent(stu, 'deep-analysis')}
                  className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition"
                >
                  Hologram
                </button>
              </div>
            </div>
          );
        })}

        {students.length === 0 && (
          <div className="md:col-span-2 xl:col-span-3 hud-panel rounded-2xl p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-white">No students in your roster yet.</p>
            <p className="text-xs text-slate-400">
              Click “Add Student (Create Login)” to provision your first athlete’s email & password.
            </p>
          </div>
        )}
      </div>

      {/* Add Student & Provision Login Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="hud-panel rounded-3xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-cyan-400" />
                {createdCreds ? 'Student Login Ready to Send!' : 'Provision New Student Login'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            {createdCreds ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-300">
                  Send these credentials to <strong>{createdCreds.credentials.name}</strong> (or their parent) so they can sign in to DiamondIQ:
                </p>
                <div className="rounded-2xl bg-slate-950 border border-cyan-400/40 p-4 space-y-2 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">App Link:</span>
                    <span className="text-cyan-300">{createdCreds.credentials.appUrl}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Login Email:</span>
                    <span className="text-white font-bold">{createdCreds.credentials.email}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Password:</span>
                    <span className="text-emerald-300 font-bold">{createdCreds.credentials.password}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyCredentials}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2.5 text-xs font-bold text-white"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copied to Clipboard!' : 'Copy Login Details'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = createdCreds.student;
                      setShowAddModal(false);
                      onSelectStudent(target);
                    }}
                    className="flex-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold py-2.5 text-xs"
                  >
                    Open {createdCreds.student.name} →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateStudent} className="space-y-3">
                {formError && (
                  <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3 py-2 text-xs text-red-200">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Student Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Tyler Brooks"
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Student Login Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@email.com"
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1">Initial Password</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Assign initial password (6+ chars)"
                      className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setPassword(generateStrongPassword())}
                      className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-cyan-200"
                    >
                      Generate
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Position</label>
                    <input
                      type="text"
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Bats / Throws</label>
                    <div className="flex gap-1">
                      <select
                        value={bats}
                        onChange={(e) => setBats(e.target.value as Handedness)}
                        className="w-1/2 rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-white"
                      >
                        <option value="R">B:R</option>
                        <option value="L">B:L</option>
                      </select>
                      <select
                        value={throwsHand}
                        onChange={(e) => setThrowsHand(e.target.value as Handedness)}
                        className="w-1/2 rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-white"
                      >
                        <option value="R">T:R</option>
                        <option value="L">T:L</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Age / Grad</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-1/2 rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-white"
                      />
                      <input
                        type="number"
                        value={gradYear}
                        onChange={(e) => setGradYear(e.target.value)}
                        className="w-1/2 rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Optional Initial Baseline Metrics */}
                <div className="pt-2 border-t border-slate-800">
                  <div className="text-[11px] font-bold text-cyan-300 mb-2">
                    Initial Progress Baseline (Optional — can add later)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      step="0.1"
                      value={baselineMph}
                      onChange={(e) => setBaselineMph(e.target.value)}
                      placeholder="Max MPH"
                      className="rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={baselineExit}
                      onChange={(e) => setBaselineExit(e.target.value)}
                      placeholder="Exit Velo"
                      className="rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={baselinePop}
                      onChange={(e) => setBaselinePop(e.target.value)}
                      placeholder="Pop-Time (s)"
                      className="rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold py-2.5 text-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  Create Student Login
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
