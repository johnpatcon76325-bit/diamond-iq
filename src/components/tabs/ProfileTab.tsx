import React, { useState } from 'react';
import { Bell, KeyRound, Save, User } from 'lucide-react';
import type { Handedness, StudentProfile } from '../../types/domain';

interface ProfileTabProps {
  student: StudentProfile;
  isStudentSelf: boolean;
  onUpdateProfile: (patch: Partial<StudentProfile>) => Promise<void>;
  onUpdatePassword: (newPass: string) => Promise<void>;
  onTogglePush: (enabled: boolean) => Promise<void>;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  student,
  isStudentSelf,
  onUpdateProfile,
  onUpdatePassword,
  onTogglePush,
}) => {
  const [name, setName] = useState(student.name);
  const [position, setPosition] = useState(student.position);
  const [age, setAge] = useState(String(student.age));
  const [gradYear, setGradYear] = useState(String(student.gradYear));
  const [bats, setBats] = useState<Handedness>(student.bats);
  const [throwsHand, setThrowsHand] = useState<Handedness>(student.throws);
  const [height, setHeight] = useState(student.height);
  const [weightLbs, setWeightLbs] = useState(String(student.weightLbs));
  const [goals, setGoals] = useState(student.goals);
  const [timezone, setTimezone] = useState(student.timezone);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [passNotice, setPassNotice] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      name: name.trim(),
      position: position.trim(),
      age: Number(age) || student.age,
      gradYear: Number(gradYear) || student.gradYear,
      bats,
      throws: throwsHand,
      height: height.trim(),
      weightLbs: Number(weightLbs) || student.weightLbs,
      goals: goals.trim(),
      timezone,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassNotice(null);
    try {
      await onUpdatePassword(newPassword);
      setNewPassword('');
      setPassNotice('Password updated!');
    } catch (err) {
      setPassNotice(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleSaveProfile} className="lg:col-span-8 hud-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <User className="w-5 h-5 text-cyan-400" />
            Athlete Profile
          </h2>
          <span className="text-xs font-mono text-slate-400">{student.email}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Full Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Position(s)</label>
            <input type="text" value={position} onChange={(e) => setPosition(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Age</label>
            <input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Graduation Year</label>
            <input type="number" value={gradYear} onChange={(e) => setGradYear(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Bats / Throws</label>
            <div className="flex gap-2">
              <select value={bats} onChange={(e) => setBats(e.target.value as Handedness)} className="w-1/2 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white">
                <option value="R">Bats Right</option>
                <option value="L">Bats Left</option>
              </select>
              <select value={throwsHand} onChange={(e) => setThrowsHand(e.target.value as Handedness)} className="w-1/2 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white">
                <option value="R">Throws Right</option>
                <option value="L">Throws Left</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Height</label>
              <input type="text" value={height} onChange={(e) => setHeight(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Weight (lbs)</label>
              <input type="number" value={weightLbs} onChange={(e) => setWeightLbs(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400 block mb-1">Season Goals & Focus</label>
          <textarea
            rows={3}
            value={goals}
            onChange={(e) => setGoals(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="text-xs text-slate-400 block mb-1">Local Timezone (for Morning Lock-Screen Quote)</label>
          <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white">
            <option value="America/New_York">Eastern (America/New_York)</option>
            <option value="America/Chicago">Central (America/Chicago)</option>
            <option value="America/Denver">Mountain (America/Denver)</option>
            <option value="America/Los_Angeles">Pacific (America/Los_Angeles)</option>
          </select>
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedNotice ? (
            <span className="text-xs font-semibold text-emerald-300">Profile saved & synced!</span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-5 py-2.5 text-sm"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </button>
        </div>
      </form>

      <div className="lg:col-span-4 space-y-4">
        {/* Morning Push Notification Settings */}
        <div className="hud-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400" />
            Lock-Screen Morning Quote Alerts
          </h3>
          <p className="text-xs text-slate-400">
            Receive your coach’s motivational quote directly on your phone lock screen every morning—even without opening the app.
          </p>
          <button
            type="button"
            onClick={() => onTogglePush(!student.pushEnabled)}
            className={`w-full rounded-xl py-2.5 text-xs font-bold border transition ${
              student.pushEnabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-cyan-500 text-slate-950 border-cyan-400'
            }`}
          >
            {student.pushEnabled ? 'Morning Alerts Enabled (Tap to Pause)' : 'Enable Morning Lock-Screen Push'}
          </button>
        </div>

        {/* Password Update (when student is logged in) */}
        {isStudentSelf && (
          <form onSubmit={handleChangePassword} className="hud-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              Update Your Password
            </h3>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (6+ chars)"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
            {passNotice && <p className="text-xs text-emerald-300">{passNotice}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2 text-xs font-bold text-white"
            >
              Change Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
