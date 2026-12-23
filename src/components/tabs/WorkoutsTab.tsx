import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Dumbbell,
  Edit3,
  Layers,
  Library,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { WorkoutDay, WorkoutExercise, WorkoutPlan } from '../../types/domain';
import { formatLocalDateKey } from '../../data/quoteBank';
import {
  libraryExerciseToPlanExercise,
  WORKOUT_LIBRARY,
  WORKOUT_TEMPLATES,
  type LibraryExerciseItem,
  type WorkoutFocusTag,
  type WorkoutTemplatePreset,
} from '../../data/coachingLibrary';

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

const FOCUS_TAGS: ('All' | WorkoutFocusTag)[] = [
  'All',
  'Lower-Half Power',
  'Rotational Core',
  'Upper & Pressing',
  'Arm Care & Velo',
  'Bat Speed & Grip',
  'Catching Quickness',
  'Speed & Agility',
  'Mobility & Recovery',
];

export const WorkoutsTab: React.FC<WorkoutsTabProps> = ({ plan, isCoach, onSavePlan }) => {
  const today = formatLocalDateKey();

  // Coach click-to-build library & templates state
  const [showLibrary, setShowLibrary] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [focusFilter, setFocusFilter] = useState<'All' | WorkoutFocusTag>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetDayId, setTargetDayId] = useState<string>(plan.days[0]?.id ?? '');
  const [justAddedNotice, setJustAddedNotice] = useState<string | null>(null);

  // Plan title & day editing
  const [editingTitle, setEditingTitle] = useState(false);
  const [planTitleDraft, setPlanTitleDraft] = useState(plan.title);
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [dayLabelDraft, setDayLabelDraft] = useState('');
  const [dayFocusDraft, setDayFocusDraft] = useState('');

  // Custom exercise creation / inline edit
  const [addingDayId, setAddingDayId] = useState<string | null>(null);
  const [exName, setExName] = useState('');
  const [exCat, setExCat] = useState<WorkoutExercise['category']>('strength');
  const [exSets, setExSets] = useState('3');
  const [exReps, setExReps] = useState('8');
  const [exLoad, setExLoad] = useState('');
  const [exCue, setExCue] = useState('');

  const [editingExKey, setEditingExKey] = useState<string | null>(null);
  const [editExSets, setEditExSets] = useState('3');
  const [editExReps, setEditExReps] = useState('8');
  const [editExLoad, setEditExLoad] = useState('');
  const [editExCue, setEditExCue] = useState('');

  const effectiveTargetDayId = plan.days.some((d) => d.id === targetDayId)
    ? targetDayId
    : (plan.days[0]?.id ?? '');

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WORKOUT_LIBRARY.filter((item) => {
      if (focusFilter !== 'All' && item.focusTag !== focusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.focusTag.toLowerCase().includes(q) ||
        item.cue.toLowerCase().includes(q)
      );
    });
  }, [focusFilter, searchQuery]);

  const flashNotice = (msg: string) => {
    setJustAddedNotice(msg);
    setTimeout(() => setJustAddedNotice(null), 2200);
  };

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

  const handleQuickAddFromLibrary = async (item: LibraryExerciseItem) => {
    const newEx = libraryExerciseToPlanExercise(item);
    let nextDays: WorkoutDay[];
    if (plan.days.length === 0) {
      const createdDay: WorkoutDay = {
        id: `day-${Date.now()}`,
        dayLabel: 'Day 1 — Tailored Focus',
        focus: item.focusTag,
        exercises: [newEx],
      };
      nextDays = [createdDay];
      setTargetDayId(createdDay.id);
    } else {
      const destId = effectiveTargetDayId || plan.days[0].id;
      nextDays = plan.days.map((d) =>
        d.id === destId ? { ...d, exercises: [...d.exercises, newEx] } : d
      );
    }
    await onSavePlan({ ...plan, days: nextDays });
    flashNotice(`Added "${item.name}"`);
  };

  const handleApplyTemplate = async (tpl: WorkoutTemplatePreset, replaceExisting: boolean) => {
    const stampedDays: WorkoutDay[] = tpl.days.map((d, idx) => ({
      id: `day-${Date.now()}-${idx}`,
      dayLabel: d.dayLabel,
      focus: d.focus,
      exercises: d.exercises.map((ex, eIdx) => ({
        ...ex,
        id: `ex-${Date.now()}-${idx}-${eIdx}`,
        completedDates: [],
      })),
    }));
    const nextPlan: WorkoutPlan = {
      ...plan,
      title: replaceExisting ? tpl.title : plan.title,
      days: replaceExisting ? stampedDays : [...plan.days, ...stampedDays],
    };
    await onSavePlan(nextPlan);
    if (stampedDays[0]) setTargetDayId(stampedDays[0].id);
    setShowTemplates(false);
    flashNotice(replaceExisting ? `Loaded "${tpl.title}"` : `Appended "${tpl.title}"`);
  };

  const handleSaveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTitleDraft.trim()) return;
    await onSavePlan({ ...plan, title: planTitleDraft.trim() });
    setEditingTitle(false);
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

  const startEditExercise = (dayId: string, ex: WorkoutExercise) => {
    setEditingExKey(`${dayId}:${ex.id}`);
    setEditExSets(String(ex.sets));
    setEditExReps(ex.reps);
    setEditExLoad(ex.loadNote);
    setEditExCue(ex.cue);
  };

  const handleSaveEditExercise = async (e: React.FormEvent, dayId: string, exId: string) => {
    e.preventDefault();
    await onSavePlan({
      ...plan,
      days: plan.days.map((d) =>
        d.id !== dayId
          ? d
          : {
              ...d,
              exercises: d.exercises.map((ex) =>
                ex.id !== exId
                  ? ex
                  : {
                      ...ex,
                      sets: Number(editExSets) || ex.sets,
                      reps: editExReps.trim() || ex.reps,
                      loadNote: editExLoad.trim(),
                      cue: editExCue.trim(),
                    }
              ),
            }
      ),
    });
    setEditingExKey(null);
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
    const created: WorkoutDay = {
      id: `day-${Date.now()}`,
      dayLabel: `Day ${plan.days.length + 1} — Custom Block`,
      focus: 'Strength & Rotational Power',
      exercises: [],
    };
    await onSavePlan({
      ...plan,
      days: [...plan.days, created],
    });
    setTargetDayId(created.id);
  };

  const startEditDay = (day: WorkoutDay) => {
    setEditingDayId(day.id);
    setDayLabelDraft(day.dayLabel);
    setDayFocusDraft(day.focus);
  };

  const handleSaveDayHeader = async (e: React.FormEvent, dayId: string) => {
    e.preventDefault();
    await onSavePlan({
      ...plan,
      days: plan.days.map((d) =>
        d.id === dayId
          ? {
              ...d,
              dayLabel: dayLabelDraft.trim() || d.dayLabel,
              focus: dayFocusDraft.trim() || d.focus,
            }
          : d
      ),
    });
    setEditingDayId(null);
  };

  const handleRemoveDay = async (dayId: string) => {
    await onSavePlan({
      ...plan,
      days: plan.days.filter((d) => d.id !== dayId),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Coach Click-to-Build Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {editingTitle && isCoach ? (
            <form onSubmit={handleSaveTitle} className="flex items-center gap-2">
              <input
                type="text"
                value={planTitleDraft}
                onChange={(e) => setPlanTitleDraft(e.target.value)}
                className="rounded-lg bg-slate-950 border border-cyan-400/50 px-3 py-1.5 text-sm font-bold text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-cyan-500 text-slate-950 font-bold px-3 py-1.5 text-xs"
              >
                Save
              </button>
            </form>
          ) : (
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-cyan-400" />
              <span>{plan.title}</span>
              {isCoach && (
                <button
                  type="button"
                  onClick={() => {
                    setPlanTitleDraft(plan.title);
                    setEditingTitle(true);
                  }}
                  aria-label="Edit workout plan title"
                  className="text-slate-400 hover:text-cyan-300"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </h2>
          )}
          <p className="text-xs text-slate-400">
            Checking off Strength & Quickness exercises automatically fills your Progress milestone pie chart!
          </p>
        </div>

        {isCoach && (
          <div className="flex flex-wrap items-center gap-2">
            {justAddedNotice && (
              <span className="text-xs font-mono font-bold text-emerald-300">{justAddedNotice}</span>
            )}
            <button
              type="button"
              onClick={() => {
                setShowLibrary((v) => !v);
                setShowTemplates(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                showLibrary
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-cyan-500/20 border-cyan-400/45 text-cyan-100 hover:bg-cyan-500/30'
              }`}
            >
              <Library className="w-4 h-4" />
              Click-to-Build Library
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTemplates((v) => !v);
                setShowLibrary(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                showTemplates
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-800 border-slate-700 text-amber-200 hover:bg-slate-700'
              }`}
            >
              <Layers className="w-4 h-4" />
              Goal Templates
            </button>
            <button
              type="button"
              onClick={handleAddDay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-bold text-cyan-200"
            >
              <Plus className="w-4 h-4" />
              Add Day
            </button>
          </div>
        )}
      </div>

      {/* Coach 1-Click Starter Templates Drawer */}
      {isCoach && showTemplates && (
        <div className="hud-panel rounded-2xl p-4 space-y-3 border-amber-400/35">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              1-Click Goal-Driven Baseball Templates
            </div>
            <span className="text-[11px] text-slate-400">Append a block or replace the whole plan</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {WORKOUT_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="rounded-xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-2.5">
                <div>
                  <h4 className="text-sm font-bold text-white">{tpl.title}</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">{tpl.subtitle}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl, false)}
                    className="flex-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 py-1.5 text-[11px] font-bold text-cyan-200"
                  >
                    + Append Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl, true)}
                    className="flex-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 py-1.5 text-[11px] font-bold text-amber-200"
                  >
                    Replace Plan
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Coach Click-to-Build Exercise Library Drawer */}
      {isCoach && showLibrary && (
        <div className="hud-panel rounded-2xl p-4 space-y-3 border-cyan-400/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-cyan-200 flex items-center gap-1.5">
                <Library className="w-4 h-4 text-cyan-400" />
                Click-to-Build Exercise Catalog (Tailor by Student Need)
              </h3>
              <p className="text-[11px] text-slate-400">
                Filter by focus area and click <strong>+ Add</strong> to drop exercises directly into the selected training day.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-[11px] text-slate-300 font-semibold flex items-center gap-1.5">
                <span>Add to:</span>
                <select
                  value={effectiveTargetDayId}
                  onChange={(e) => setTargetDayId(e.target.value)}
                  className="rounded-lg bg-slate-950 border border-cyan-500/35 px-2.5 py-1.5 text-xs text-cyan-100"
                >
                  {plan.days.length === 0 ? (
                    <option value="">Auto-create Day 1</option>
                  ) : (
                    plan.days.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.dayLabel}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lifts or drills..."
                  className="rounded-lg bg-slate-950 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white w-48"
                />
              </div>
            </div>
          </div>

          {/* Focus Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {FOCUS_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setFocusFilter(tag)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                  focusFilter === tag
                    ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                    : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-cyan-400/50'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Clickable Exercise Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredLibrary.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-slate-950/90 border border-slate-800 hover:border-cyan-400/45 p-3 flex flex-col justify-between gap-2 transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-white leading-snug">{item.name}</span>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${CAT_BADGE[item.category]}`}>
                      {item.category.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-cyan-300 mt-1">
                    {item.sets} × {item.reps} · <span className="text-slate-400">{item.loadNote}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{item.cue}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleQuickAddFromLibrary(item)}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-400 hover:text-slate-950 border border-cyan-400/40 py-1.5 text-[11px] font-bold text-cyan-100 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add to Training Day
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Training Days */}
      <div className="space-y-4">
        {plan.days.map((day) => (
          <div key={day.id} className="hud-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              {editingDayId === day.id && isCoach ? (
                <form
                  onSubmit={(e) => handleSaveDayHeader(e, day.id)}
                  className="flex flex-wrap items-center gap-2 flex-1"
                >
                  <input
                    type="text"
                    value={dayLabelDraft}
                    onChange={(e) => setDayLabelDraft(e.target.value)}
                    placeholder="Day Label (e.g. Monday — Lower Power)"
                    className="rounded-lg bg-slate-950 border border-cyan-400/45 px-2.5 py-1 text-xs font-bold text-cyan-200"
                  />
                  <input
                    type="text"
                    value={dayFocusDraft}
                    onChange={(e) => setDayFocusDraft(e.target.value)}
                    placeholder="Focus"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white flex-1 min-w-[160px]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-cyan-500 text-slate-950 font-bold px-3 py-1 text-xs"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                    {day.dayLabel}
                  </div>
                  <h3 className="text-base font-bold text-white">{day.focus}</h3>
                </div>
              )}

              {isCoach && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditDay(day)}
                    className="rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300"
                  >
                    Rename Day
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingDayId(addingDayId === day.id ? null : day.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-cyan-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Custom Exercise
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveDay(day.id)}
                    aria-label="Delete training day"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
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
              {day.exercises.length === 0 && (
                <p className="text-xs text-slate-500 py-2">
                  No exercises in this block yet — open <strong>Click-to-Build Library</strong> above to add lifts with one click.
                </p>
              )}
              {day.exercises.map((ex) => {
                const doneToday = ex.completedDates.includes(today);
                const isEditingThis = editingExKey === `${day.id}:${ex.id}`;
                return (
                  <div
                    key={ex.id}
                    className={`rounded-xl border p-3.5 transition ${
                      doneToday
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    {isEditingThis && isCoach ? (
                      <form
                        onSubmit={(e) => handleSaveEditExercise(e, day.id, ex.id)}
                        className="grid grid-cols-1 sm:grid-cols-6 gap-2"
                      >
                        <div className="sm:col-span-2 text-xs font-bold text-white flex items-center">
                          {ex.name}
                        </div>
                        <input
                          type="number"
                          value={editExSets}
                          onChange={(e) => setEditExSets(e.target.value)}
                          placeholder="Sets"
                          className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={editExReps}
                          onChange={(e) => setEditExReps(e.target.value)}
                          placeholder="Reps"
                          className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={editExLoad}
                          onChange={(e) => setEditExLoad(e.target.value)}
                          placeholder="Load"
                          className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs py-1"
                        >
                          Update
                        </button>
                        <input
                          type="text"
                          value={editExCue}
                          onChange={(e) => setEditExCue(e.target.value)}
                          placeholder="Coaching cue"
                          className="sm:col-span-6 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white"
                        />
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">{ex.name}</span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${CAT_BADGE[ex.category]}`}
                            >
                              {ex.category.replace('_', ' ')}
                            </span>
                            <span className="text-xs font-mono text-cyan-300">
                              {ex.sets} × {ex.reps}
                            </span>
                            {ex.loadNote && (
                              <span className="text-xs text-slate-400">· {ex.loadNote}</span>
                            )}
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
                            {doneToday ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                            <span>{doneToday ? 'Done Today' : 'Mark Done Today'}</span>
                          </button>
                          {isCoach && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEditExercise(day.id, ex)}
                                aria-label="Edit exercise"
                                className="p-2 rounded-lg text-slate-400 hover:text-cyan-300"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveExercise(day.id, ex.id)}
                                aria-label="Remove exercise"
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-400"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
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
