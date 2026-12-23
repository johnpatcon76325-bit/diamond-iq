import React, { useState } from 'react';
import { CheckCircle2, Circle, Dumbbell, Plus, Trash2 } from 'lucide-react';
import type { WorkoutExercise, WorkoutPlan } from '../../types/domain';
import { formatLocalDateKey } from '../../data/quoteBank';

interface WorkoutsTabProps {
  plan: WorkoutPlan;
  isCoach: boolean;
  onSavePlan: (plan: WorkoutPlan) => Promise<void>;
}

const CAT_BADGE: Record<WorkoutExercise['category'], string> = {
  strength: 'bg-cyan-500/20 text-cyan-200',
  quickness: 'bg-amber-500/20 text-amber-200',
  arm_care: 'bg-emerald-500/20 text-emerald-200',
  mobility: 'bg-purple-500/20 text-purple-200',
};

export const WorkoutsTab: React.FC<WorkoutsTabProps> = ({ plan, isCoach, onSavePlan }) => {
  const today = formatLocalDateKey();
  const [addingDayId, setAddingDayId] = useState<string | null>(null);
  const [exName, setExName] = useState('');
  const [exCat, setExCat] = useState<WorkoutExercise['category']>('strength');
  const [exSets, setExSets] = useState('3');
  const [exReps, setExReps] = useState('8');
  const [exLoad, setExLoad] = useState('');
  const [exCue, setExCue] = useState('');

  const toggleExerciseToday = async (dayId: string, exerciseId: string) => {
    const updated: WorkoutPlan = {
      ...plan,
      days: plan.days.map((d) => {
        if (d.id !== dayId) return d;
        return {
          ...d,
          exercises: d.exercises.map((ex) => {
            if (ex.id !== exerciseId) return ex;
            const hasToday = ex.completedDates.includes(today);
            return {
              ...ex,
              completedDates: hasToday
                ? ex.completedDates.filter((dt) => dt !== today)
                : [...ex.completedDates, today],
            };
          }),
        };
      }),
    };
    await onSavePlan(updated);
  };

  const handleAddExercise = async (e: React.FormEvent, dayId: string) => {
    e.preventDefault();
    if (!exName.trim()) return;
    const newEx: WorkoutExercise = {
      id: `ex-${Date.now()}`,
      name: exName.trim(),
      category: exCat,
      sets: Number(exSets) || 3,
      reps: exReps.trim() || '8',
      loadNote: exLoad.trim() || 'Coach prescribed',
      cue: exCue.trim() || 'Explosive intent, clean posture.',
      completedDates: [],
    };
    const updated: WorkoutPlan = {
      ...plan,
      days: plan.days.map((d) => (d.id === dayId ? { ...d, exercises: [...d.exercises, newEx] } : d)),
    };
    await onSavePlan(updated);
    setExName('');
    setExLoad('');
    setExCue('');
    setAddingDayId(null);
  };

  const handleRemoveExercise = async (dayId: string, exId: string) => {
    await onSavePlan({
      ...plan,
      days: plan.days.map((d) =>
        d.id === dayId ? { ...d, exercises: d.exercises.filter((x) => x.id !== exId) } : d
      ),
    });
  };

  const handleAddDay = async () => {
    await onSavePlan({
      ...plan,
      days: [
        ...plan.days,
        {
          id: `day-${Date.now()}`,
          dayLabel: `Training Block ${plan.days.length + 1}`,
          focus: 'Strength & Rotational Power',
          exercises: [],
        },
      ],
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-cyan-400" />
            {plan.title}
          </h2>
          <p className="text-xs text-slate-400">
            Checking off Strength & Quickness exercises automatically fills your Progress milestone pie chart!
          </p>
        </div>
        {isCoach && (
          <button
            type="button"
            onClick={handleAddDay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
          >
            <Plus className="w-4 h-4" />
            Add Training Day
          </button>
        )}
      </div>

      <div className="space-y-4">
        {plan.days.map((day) => (
          <div key={day.id} className="hud-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">{day.dayLabel}</div>
                <h3 className="text-base font-bold text-white">{day.focus}</h3>
              </div>
              {isCoach && (
                <button
                  type="button"
                  onClick={() => setAddingDayId(addingDayId === day.id ? null : day.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-cyan-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Exercise
                </button>
              )}
            </div>

            {addingDayId === day.id && isCoach && (
              <form
                onSubmit={(e) => handleAddExercise(e, day.id)}
                className="rounded-xl bg-slate-950 border border-cyan-400/30 p-3 grid grid-cols-1 sm:grid-cols-6 gap-2"
              >
                <input
                  type="text"
                  required
                  value={exName}
                  onChange={(e) => setExName(e.target.value)}
                  placeholder="Exercise name"
                  className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                />
                <select
                  value={exCat}
                  onChange={(e) => setExCat(e.target.value as WorkoutExercise['category'])}
                  className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                >
                  <option value="strength">Strength</option>
                  <option value="quickness">Quickness</option>
                  <option value="arm_care">Arm Care</option>
                  <option value="mobility">Mobility</option>
                </select>
                <input
                  type="number"
                  value={exSets}
                  onChange={(e) => setExSets(e.target.value)}
                  placeholder="Sets"
                  className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={exReps}
                  onChange={(e) => setExReps(e.target.value)}
                  placeholder="Reps"
                  className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs px-3 py-1.5"
                >
                  Save
                </button>
                <input
                  type="text"
                  value={exLoad}
                  onChange={(e) => setExLoad(e.target.value)}
                  placeholder="Load / RPE (e.g. 185 lbs)"
                  className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={exCue}
                  onChange={(e) => setExCue(e.target.value)}
                  placeholder="Coaching cue"
                  className="sm:col-span-4 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                />
              </form>
            )}

            <div className="space-y-2">
              {day.exercises.map((ex) => {
                const doneToday = ex.completedDates.includes(today);
                return (
                  <div
                    key={ex.id}
                    className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 transition ${
                      doneToday
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{ex.name}</span>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${CAT_BADGE[ex.category]}`}>
                          {ex.category.replace('_', ' ')}
                        </span>
                        <span className="text-xs font-mono text-cyan-300">
                          {ex.sets} × {ex.reps}
                        </span>
                        {ex.loadNote && <span className="text-xs text-slate-400">· {ex.loadNote}</span>}
                      </div>
                      <p className="text-xs text-slate-400">{ex.cue}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExerciseToday(day.id, ex.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition ${
                          doneToday
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        }`}
                      >
                        {doneToday ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                        <span>{doneToday ? 'Done Today' : 'Mark Done Today'}</span>
                      </button>
                      {isCoach && (
                        <button
                          type="button"
                          onClick={() => handleRemoveExercise(day.id, ex.id)}
                          aria-label="Remove exercise"
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
