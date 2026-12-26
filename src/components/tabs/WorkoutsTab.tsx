import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Compass,
  Dumbbell,
  Edit3,
  Eye,
  Flame,
  Layers,
  Library,
  Moon,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trees,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import type {
  TrainingMethodology,
  WeekdayKey,
  WorkoutCategory,
  WorkoutDay,
  WorkoutDayTheme,
  WorkoutExercise,
  WorkoutPlan,
} from '../../types/domain';
import { formatLocalDateKey } from '../../data/quoteBank';
import {
  buildDefaultSevenDaySchedule,
  libraryExerciseToPlanExercise,
  WEEKDAY_ORDER,
  WORKOUT_LIBRARY,
  WORKOUT_TEMPLATES,
  type LibraryExerciseItem,
  type WorkoutFocusTag,
  type WorkoutTemplatePreset,
} from '../../data/coachingLibrary';
import { resolveWorkoutPictograph, type WorkoutPictographInfo } from '../../data/workoutPictographs';

interface WorkoutsTabProps {
  plan: WorkoutPlan;
  isCoach: boolean;
  onSavePlan: (plan: WorkoutPlan) => Promise<void>;
}

const CAT_BADGE: Record<WorkoutCategory, { cls: string; label: string }> = {
  strength: { cls: 'bg-cyan-500/20 text-cyan-200', label: 'Strength' },
  quickness: { cls: 'bg-amber-500/20 text-amber-200', label: 'Quickness' },
  vision_reflex: { cls: 'bg-violet-500/25 text-violet-200', label: 'Eye & Reflex' },
  nature_recovery: { cls: 'bg-emerald-500/25 text-emerald-200', label: 'Nature & Reset' },
  arm_care: { cls: 'bg-sky-500/20 text-sky-200', label: 'Arm Care' },
  mobility: { cls: 'bg-teal-500/20 text-teal-200', label: 'Mobility' },
};

const METHODOLOGY_BADGE: Record<TrainingMethodology, string> = {
  American: 'bg-blue-500/20 text-blue-200 border-blue-400/35',
  Russian: 'bg-rose-500/20 text-rose-200 border-rose-400/35',
  Japanese: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35',
  Turkish: 'bg-orange-500/20 text-orange-200 border-orange-400/35',
  'Vision/Reflex': 'bg-violet-500/25 text-violet-200 border-violet-400/40',
  'Nature/Recovery': 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40',
  Custom: 'bg-slate-700/60 text-slate-200 border-slate-600',
};

const METHODOLOGIES: TrainingMethodology[] = [
  'American',
  'Russian',
  'Japanese',
  'Turkish',
  'Vision/Reflex',
  'Nature/Recovery',
  'Custom',
];

const DAY_THEMES: Record<
  WorkoutDayTheme,
  {
    label: string;
    cardActive: string;
    cardIdle: string;
    iconColor: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  strength: {
    label: 'American Strength',
    cardActive: 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.22)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-cyan-400/45',
    iconColor: 'text-cyan-300',
    Icon: Dumbbell,
  },
  explosive: {
    label: 'Russian Explosive',
    cardActive: 'bg-rose-500/20 border-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.22)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-rose-400/45',
    iconColor: 'text-rose-300',
    Icon: Zap,
  },
  vision_reflex: {
    label: 'Eye & Reflex',
    cardActive: 'bg-violet-500/22 border-violet-400 shadow-[0_0_16px_rgba(167,139,250,0.25)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-violet-400/50',
    iconColor: 'text-violet-300',
    Icon: Eye,
  },
  global_flow: {
    label: 'Japanese & Turkish',
    cardActive: 'bg-orange-500/20 border-orange-400 shadow-[0_0_16px_rgba(251,146,60,0.22)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-orange-400/45',
    iconColor: 'text-orange-300',
    Icon: Compass,
  },
  nature: {
    label: 'Walk Through Nature',
    cardActive: 'bg-emerald-500/22 border-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.25)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-emerald-400/50',
    iconColor: 'text-emerald-300',
    Icon: Trees,
  },
  game_speed: {
    label: 'Game Speed',
    cardActive: 'bg-amber-500/20 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.22)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-amber-400/45',
    iconColor: 'text-amber-300',
    Icon: Flame,
  },
  recovery: {
    label: 'Rest & Mind',
    cardActive: 'bg-indigo-500/20 border-indigo-400 shadow-[0_0_16px_rgba(129,140,248,0.22)]',
    cardIdle: 'bg-slate-900/80 border-slate-800 hover:border-indigo-400/45',
    iconColor: 'text-indigo-300',
    Icon: Moon,
  },
};

const FOCUS_TAGS: ('All' | WorkoutFocusTag)[] = [
  'All',
  'Eye & Reflex',
  'Nature & Recovery',
  'Japanese Theory',
  'Turkish Theory',
  'Russian Theory',
  'American Strength',
  'Arm Care & Catching',
];

function getTodayWeekdayKey(): WeekdayKey {
  const jsDay = new Date().getDay(); // 0=Sun..6=Sat
  const map: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[jsDay] ?? 'mon';
}

function inferDayTheme(day: WorkoutDay): WorkoutDayTheme {
  if (day.theme && DAY_THEMES[day.theme]) return day.theme;
  const hay = `${day.dayLabel} ${day.focus}`.toLowerCase();
  if (hay.includes('nature') || hay.includes('walk') || day.weekday === 'fri') return 'nature';
  if (hay.includes('eye') || hay.includes('reflex') || hay.includes('vision') || day.weekday === 'wed') {
    return 'vision_reflex';
  }
  if (hay.includes('japanese') || hay.includes('turkish') || day.weekday === 'thu') return 'global_flow';
  if (hay.includes('russian') || hay.includes('explosive') || day.weekday === 'tue') return 'explosive';
  if (hay.includes('game') || hay.includes('speed') || day.weekday === 'sat') return 'game_speed';
  if (hay.includes('rest') || hay.includes('recovery') || day.weekday === 'sun') return 'recovery';
  return 'strength';
}

export const WorkoutsTab: React.FC<WorkoutsTabProps> = ({ plan, isCoach, onSavePlan }) => {
  const today = formatLocalDateKey();
  const todayWeekday = getTodayWeekdayKey();

  // Calendar day filter ('all' shows full Monday-Sunday week, or click any weekday card to focus on that day)
  const [selectedDayId, setSelectedDayId] = useState<'all' | string>('all');
  const [zoomPictograph, setZoomPictograph] = useState<{
    name: string;
    cue: string;
    info: WorkoutPictographInfo;
  } | null>(null);

  // Coach click-to-build library & templates state
  const [showLibrary, setShowLibrary] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [focusFilter, setFocusFilter] = useState<'All' | WorkoutFocusTag>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetDayId, setTargetDayId] = useState<string>(plan.days[0]?.id ?? '');
  const [justAddedNotice, setJustAddedNotice] = useState<string | null>(null);

  // Plan title & day header editing
  const [editingTitle, setEditingTitle] = useState(false);
  const [planTitleDraft, setPlanTitleDraft] = useState(plan.title);
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [dayLabelDraft, setDayLabelDraft] = useState('');
  const [dayFocusDraft, setDayFocusDraft] = useState('');
  const [dayThemeDraft, setDayThemeDraft] = useState<WorkoutDayTheme>('strength');
  const [dayNoteDraft, setDayNoteDraft] = useState('');

  // Custom exercise creation
  const [addingDayId, setAddingDayId] = useState<string | null>(null);
  const [exName, setExName] = useState('');
  const [exCat, setExCat] = useState<WorkoutCategory>('strength');
  const [exMethod, setExMethod] = useState<TrainingMethodology>('American');
  const [exSets, setExSets] = useState('3');
  const [exReps, setExReps] = useState('8');
  const [exLoad, setExLoad] = useState('');
  const [exCue, setExCue] = useState('');

  // Inline exercise editing
  const [editingExKey, setEditingExKey] = useState<string | null>(null);
  const [editExName, setEditExName] = useState('');
  const [editExCat, setEditExCat] = useState<WorkoutCategory>('strength');
  const [editExMethod, setEditExMethod] = useState<TrainingMethodology>('American');
  const [editExSets, setEditExSets] = useState('3');
  const [editExReps, setEditExReps] = useState('8');
  const [editExLoad, setEditExLoad] = useState('');
  const [editExCue, setEditExCue] = useState('');

  // Sort days cleanly Mon -> Sun when weekday keys are present
  const orderedDays = useMemo(() => {
    const orderIdx = (d: WorkoutDay, fallback: number) => {
      if (!d.weekday) return 100 + fallback;
      const idx = WEEKDAY_ORDER.findIndex((w) => w.key === d.weekday);
      return idx >= 0 ? idx : 100 + fallback;
    };
    return [...plan.days]
      .map((d, i) => ({ d, o: orderIdx(d, i) }))
      .sort((a, b) => a.o - b.o)
      .map((x) => x.d);
  }, [plan.days]);

  const effectiveTargetDayId = orderedDays.some((d) => d.id === targetDayId)
    ? targetDayId
    : (orderedDays[0]?.id ?? '');

  const visibleDays =
    selectedDayId === 'all'
      ? orderedDays
      : orderedDays.filter((d) => d.id === selectedDayId);

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WORKOUT_LIBRARY.filter((item) => {
      if (focusFilter !== 'All' && item.focusTag !== focusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.focusTag.toLowerCase().includes(q) ||
        item.methodology.toLowerCase().includes(q) ||
        item.cue.toLowerCase().includes(q)
      );
    });
  }, [focusFilter, searchQuery]);

  const flashNotice = (msg: string) => {
    setJustAddedNotice(msg);
    setTimeout(() => setJustAddedNotice(null), 2400);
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
      nextDays = buildDefaultSevenDaySchedule();
      nextDays[0].exercises.push(newEx);
      setTargetDayId(nextDays[0].id);
    } else {
      const destId = effectiveTargetDayId || plan.days[0].id;
      nextDays = plan.days.map((d) =>
        d.id === destId ? { ...d, exercises: [...d.exercises, newEx] } : d
      );
    }
    await onSavePlan({ ...plan, days: nextDays });
    const destLabel = orderedDays.find((d) => d.id === effectiveTargetDayId)?.dayLabel ?? 'Schedule';
    flashNotice(`Added "${item.name}" → ${destLabel}`);
  };

  const handleApplyTemplate = async (tpl: WorkoutTemplatePreset) => {
    const stampedDays: WorkoutDay[] = tpl.days.map((d, idx) => ({
      id: `wk-${d.weekday ?? idx}-${Date.now()}`,
      weekday: d.weekday,
      dayLabel: d.dayLabel,
      focus: d.focus,
      theme: d.theme,
      coachNote: d.coachNote,
      exercises: d.exercises.map((ex, eIdx) => ({
        ...ex,
        id: `ex-${Date.now()}-${idx}-${eIdx}`,
        completedDates: [],
      })),
    }));
    await onSavePlan({
      ...plan,
      title: tpl.title,
      days: stampedDays,
    });
    if (stampedDays[0]) setTargetDayId(stampedDays[0].id);
    setSelectedDayId('all');
    setShowTemplates(false);
    flashNotice(`Loaded 7-day schedule: "${tpl.title}"`);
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
      methodology: exMethod,
      sets: Number(exSets) || 1,
      reps: exReps.trim() || '10',
      loadNote: exLoad.trim() || 'Coach prescribed',
      cue: exCue.trim() || 'Intentional execution & clean rhythm.',
      completedDates: [],
    };
    await onSavePlan({
      ...plan,
      days: plan.days.map((d) => (d.id === dayId ? { ...d, exercises: [...d.exercises, newEx] } : d)),
    });
    setExName('');
    setExLoad('');
    setExCue('');
    setAddingDayId(null);
  };

  const startEditExercise = (dayId: string, ex: WorkoutExercise) => {
    setEditingExKey(`${dayId}:${ex.id}`);
    setEditExName(ex.name);
    setEditExCat(ex.category);
    setEditExMethod(ex.methodology ?? 'Custom');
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
                      name: editExName.trim() || ex.name,
                      category: editExCat,
                      methodology: editExMethod,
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

  const startEditDay = (day: WorkoutDay) => {
    setEditingDayId(day.id);
    setDayLabelDraft(day.dayLabel);
    setDayFocusDraft(day.focus);
    setDayThemeDraft(inferDayTheme(day));
    setDayNoteDraft(day.coachNote ?? '');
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
              theme: dayThemeDraft,
              coachNote: dayNoteDraft.trim(),
            }
          : d
      ),
    });
    setEditingDayId(null);
  };

  return (
    <div className="space-y-4">
      {/* Header & Coach Global Library / Templates Bar */}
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
              <Calendar className="w-5 h-5 text-cyan-400" />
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
            7-Day Weekly Calendar blending American, Russian, Japanese & Turkish training theories + Wednesday Eye/Reflex & Friday Nature Walk.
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
              Global Theory Library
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
              7-Day Templates
            </button>
          </div>
        )}
      </div>

      {/* 7-Day Interactive Weekly Calendar Strip (Mon → Sun) */}
      <div className="hud-panel rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            Weekly Calendar Schedule (Mon – Sun)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDayId('all')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${
                selectedDayId === 'all'
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              All 7 Days
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {orderedDays.map((day) => {
            const themeKey = inferDayTheme(day);
            const theme = DAY_THEMES[themeKey];
            const Icon = theme.Icon;
            const isSelected = selectedDayId === day.id;
            const isToday = day.weekday === todayWeekday;
            const doneCount = day.exercises.filter((ex) => ex.completedDates.includes(today)).length;
            const totalCount = day.exercises.length;
            const shortCode = day.weekday
              ? day.weekday.toUpperCase()
              : day.dayLabel.slice(0, 3).toUpperCase();

            return (
              <button
                key={day.id}
                type="button"
                onClick={() => {
                  setSelectedDayId((prev) => (prev === day.id ? 'all' : day.id));
                  setTargetDayId(day.id);
                }}
                className={`rounded-xl border p-2.5 text-left transition flex flex-col justify-between gap-2 ${
                  isSelected ? theme.cardActive : theme.cardIdle
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black tracking-wider text-white">{shortCode}</span>
                  <div className="flex items-center gap-1">
                    {isToday && (
                      <span className="rounded bg-cyan-400/25 border border-cyan-400/50 px-1 py-0.5 text-[9px] font-extrabold text-cyan-200">
                        TODAY
                      </span>
                    )}
                    <Icon className={`w-3.5 h-3.5 ${theme.iconColor}`} />
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-slate-100 leading-tight line-clamp-2">
                    {day.focus}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
                  <span>{totalCount} drills</span>
                  <span className={doneCount === totalCount && totalCount > 0 ? 'text-emerald-300 font-bold' : ''}>
                    {doneCount}/{totalCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Coach 1-Click 7-Day Templates Drawer */}
      {isCoach && showTemplates && (
        <div className="hud-panel rounded-2xl p-4 space-y-3 border-amber-400/35">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              1-Click 7-Day Global Hybrid Templates
            </div>
            <span className="text-[11px] text-slate-400">Load a full Monday–Sunday base, then customize any drill</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {WORKOUT_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="rounded-xl bg-slate-950/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <h4 className="text-sm font-bold text-white">{tpl.title}</h4>
                  <p className="text-[11px] text-slate-400 mt-1 leading-snug">{tpl.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="w-full rounded-lg bg-amber-500/20 hover:bg-amber-400 hover:text-slate-950 border border-amber-400/40 py-1.5 text-xs font-bold text-amber-200 transition"
                >
                  Load 7-Day Schedule
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Coach Global Methodology Click-to-Build Exercise Library */}
      {isCoach && showLibrary && (
        <div className="hud-panel rounded-2xl p-4 space-y-3 border-cyan-400/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-cyan-200 flex items-center gap-1.5">
                <Library className="w-4 h-4 text-cyan-400" />
                Global Methodology & Specialty Drill Catalog
              </h3>
              <p className="text-[11px] text-slate-400">
                Mix Japanese, Turkish, Russian, American Strength, Wednesday Eye & Reflex, and Friday Nature drills into any day of the week.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-[11px] text-slate-300 font-semibold flex items-center gap-1.5">
                <span>Drop into:</span>
                <select
                  value={effectiveTargetDayId}
                  onChange={(e) => setTargetDayId(e.target.value)}
                  className="rounded-lg bg-slate-950 border border-cyan-500/35 px-2.5 py-1.5 text-xs text-cyan-100"
                >
                  {orderedDays.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.dayLabel} — {d.focus}
                    </option>
                  ))}
                </select>
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ping-pong, Turkish, squat..."
                  className="rounded-lg bg-slate-950 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white w-56"
                />
              </div>
            </div>
          </div>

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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredLibrary.map((item) => {
              const catInfo = CAT_BADGE[item.category];
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-slate-950/90 border border-slate-800 hover:border-cyan-400/45 p-3 flex flex-col justify-between gap-2 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-white leading-snug">{item.name}</span>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                          METHODOLOGY_BADGE[item.methodology]
                        }`}
                      >
                        {item.methodology}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${catInfo.cls}`}>
                        {catInfo.label}
                      </span>
                      <span className="text-[11px] font-mono text-cyan-300">
                        {item.sets} × {item.reps}
                      </span>
                      <span className="text-[10px] text-slate-400">· {item.loadNote}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{item.cue}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickAddFromLibrary(item)}
                    className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-400 hover:text-slate-950 border border-cyan-400/40 py-1.5 text-[11px] font-bold text-cyan-100 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to Selected Day
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Detailed Weekly Day Cards */}
      <div className="space-y-4">
        {visibleDays.map((day) => {
          const themeKey = inferDayTheme(day);
          const theme = DAY_THEMES[themeKey];
          const DayIcon = theme.Icon;
          return (
            <div key={day.id} className="hud-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                {editingDayId === day.id && isCoach ? (
                  <form
                    onSubmit={(e) => handleSaveDayHeader(e, day.id)}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 flex-1"
                  >
                    <input
                      type="text"
                      value={dayLabelDraft}
                      onChange={(e) => setDayLabelDraft(e.target.value)}
                      placeholder="Day (e.g. Wednesday)"
                      className="sm:col-span-3 rounded-lg bg-slate-950 border border-cyan-400/45 px-2.5 py-1.5 text-xs font-bold text-cyan-200"
                    />
                    <input
                      type="text"
                      value={dayFocusDraft}
                      onChange={(e) => setDayFocusDraft(e.target.value)}
                      placeholder="Day Focus (e.g. Eye & Reflex Training)"
                      className="sm:col-span-5 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                    />
                    <select
                      value={dayThemeDraft}
                      onChange={(e) => setDayThemeDraft(e.target.value as WorkoutDayTheme)}
                      className="sm:col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-200"
                    >
                      {(Object.keys(DAY_THEMES) as WorkoutDayTheme[]).map((tk) => (
                        <option key={tk} value={tk}>
                          {DAY_THEMES[tk].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="sm:col-span-2 rounded-lg bg-cyan-500 text-slate-950 font-bold px-3 py-1.5 text-xs"
                    >
                      Save Day
                    </button>
                    <input
                      type="text"
                      value={dayNoteDraft}
                      onChange={(e) => setDayNoteDraft(e.target.value)}
                      placeholder="Coach theme note for this day..."
                      className="sm:col-span-12 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </form>
                ) : (
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <DayIcon className={`w-4 h-4 ${theme.iconColor}`} />
                      <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                        {day.dayLabel}
                      </span>
                      <span className="rounded-full bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {theme.label}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white">{day.focus}</h3>
                    {day.coachNote && (
                      <p className="text-xs text-slate-400">{day.coachNote}</p>
                    )}
                  </div>
                )}

                {isCoach && editingDayId !== day.id && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditDay(day)}
                      className="rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300"
                    >
                      Customize Day
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetDayId(day.id);
                        setShowLibrary(true);
                      }}
                      className="rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200"
                    >
                      + From Library
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingDayId(addingDayId === day.id ? null : day.id);
                        if (day.weekday === 'wed') {
                          setExCat('vision_reflex');
                          setExMethod('Vision/Reflex');
                        } else if (day.weekday === 'fri') {
                          setExCat('nature_recovery');
                          setExMethod('Nature/Recovery');
                        } else if (day.weekday === 'tue') {
                          setExCat('quickness');
                          setExMethod('Russian');
                        } else if (day.weekday === 'thu') {
                          setExCat('mobility');
                          setExMethod('Japanese');
                        } else {
                          setExCat('strength');
                          setExMethod('American');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-cyan-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Custom Drill
                    </button>
                  </div>
                )}
              </div>

              {/* Add Custom Drill / Non-Standard Activity Form */}
              {addingDayId === day.id && isCoach && (
                <form
                  onSubmit={(e) => handleAddExercise(e, day.id)}
                  className="rounded-xl bg-slate-950 border border-cyan-400/30 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    required
                    value={exName}
                    onChange={(e) => setExName(e.target.value)}
                    placeholder="Drill / Activity name (e.g. Colored Wall-Ball Reflex)"
                    className="sm:col-span-4 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    value={exMethod}
                    onChange={(e) => setExMethod(e.target.value as TrainingMethodology)}
                    className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                  >
                    {METHODOLOGIES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={exCat}
                    onChange={(e) => setExCat(e.target.value as WorkoutCategory)}
                    className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                  >
                    <option value="strength">Strength</option>
                    <option value="quickness">Quickness</option>
                    <option value="vision_reflex">Eye & Reflex</option>
                    <option value="nature_recovery">Nature & Reset</option>
                    <option value="arm_care">Arm Care</option>
                    <option value="mobility">Mobility</option>
                  </select>
                  <input
                    type="number"
                    value={exSets}
                    onChange={(e) => setExSets(e.target.value)}
                    placeholder="Sets"
                    className="sm:col-span-1 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={exReps}
                    onChange={(e) => setExReps(e.target.value)}
                    placeholder="Reps / Time"
                    className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-1 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs px-2 py-1.5"
                  >
                    Add
                  </button>
                  <input
                    type="text"
                    value={exLoad}
                    onChange={(e) => setExLoad(e.target.value)}
                    placeholder="Equipment / Load (e.g. Ping-pong balls, 225 lbs, Outdoor trail)"
                    className="sm:col-span-5 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={exCue}
                    onChange={(e) => setExCue(e.target.value)}
                    placeholder="Coach intent / cue"
                    className="sm:col-span-7 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                </form>
              )}

              {/* Exercises & Activities List */}
              <div className="space-y-2">
                {day.exercises.length === 0 && (
                  <p className="text-xs text-slate-500 py-2">
                    Rest / open slot — tap <strong>+ From Library</strong> or <strong>+ Custom Drill</strong> to tailor this day.
                  </p>
                )}
                {day.exercises.map((ex) => {
                  const doneToday = ex.completedDates.includes(today);
                  const isEditingThis = editingExKey === `${day.id}:${ex.id}`;
                  const catInfo = CAT_BADGE[ex.category] ?? CAT_BADGE.strength;
                  const methodBadge = ex.methodology ? METHODOLOGY_BADGE[ex.methodology] : null;
                  const picto = resolveWorkoutPictograph(ex);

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
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                        >
                          <input
                            type="text"
                            value={editExName}
                            onChange={(e) => setEditExName(e.target.value)}
                            className="sm:col-span-4 rounded-lg bg-slate-950 border border-cyan-400/40 px-2.5 py-1 text-xs font-bold text-white"
                          />
                          <select
                            value={editExMethod}
                            onChange={(e) => setEditExMethod(e.target.value as TrainingMethodology)}
                            className="sm:col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                          >
                            {METHODOLOGIES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editExCat}
                            onChange={(e) => setEditExCat(e.target.value as WorkoutCategory)}
                            className="sm:col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                          >
                            <option value="strength">Strength</option>
                            <option value="quickness">Quickness</option>
                            <option value="vision_reflex">Eye & Reflex</option>
                            <option value="nature_recovery">Nature & Reset</option>
                            <option value="arm_care">Arm Care</option>
                            <option value="mobility">Mobility</option>
                          </select>
                          <input
                            type="number"
                            value={editExSets}
                            onChange={(e) => setEditExSets(e.target.value)}
                            placeholder="Sets"
                            className="sm:col-span-1 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={editExReps}
                            onChange={(e) => setEditExReps(e.target.value)}
                            placeholder="Reps"
                            className="sm:col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                          />
                          <button
                            type="submit"
                            className="sm:col-span-1 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs py-1"
                          >
                            Save
                          </button>
                          <input
                            type="text"
                            value={editExLoad}
                            onChange={(e) => setEditExLoad(e.target.value)}
                            placeholder="Equipment / Load"
                            className="sm:col-span-4 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={editExCue}
                            onChange={(e) => setEditExCue(e.target.value)}
                            placeholder="Coaching cue"
                            className="sm:col-span-8 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white"
                          />
                        </form>
                      ) : (
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          {/* Left: Exercise Info + Action Buttons */}
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold text-white">{ex.name}</span>
                                {ex.methodology && methodBadge && (
                                  <span
                                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${methodBadge}`}
                                  >
                                    {ex.methodology}
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${catInfo.cls}`}
                                >
                                  {catInfo.label}
                                </span>
                                <span className="text-xs font-mono text-cyan-300">
                                  {ex.sets} × {ex.reps}
                                </span>
                                {ex.loadNote && (
                                  <span className="text-xs text-slate-400">· {ex.loadNote}</span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400 leading-relaxed">{ex.cue}</p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleExerciseToday(day.id, ex.id)}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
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
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveExercise(day.id, ex.id)}
                                    aria-label="Remove exercise"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800/80"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Right: Realistic 3-Frame Movement Sequence Pictograph */}
                          <button
                            type="button"
                            onClick={() => setZoomPictograph({ name: ex.name, cue: ex.cue, info: picto })}
                            title="Tap to enlarge 3-frame form guide"
                            className="group shrink-0 w-full md:w-64 lg:w-72 rounded-xl overflow-hidden border border-cyan-500/25 hover:border-cyan-400/70 bg-[#0b1324] transition text-left"
                          >
                            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0b1324]">
                              <img
                                src={picto.imageUrl}
                                alt={picto.alt}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                              <span className="absolute top-1.5 right-1.5 rounded-md bg-slate-950/80 border border-cyan-400/35 p-1 text-cyan-300 opacity-80 group-hover:opacity-100">
                                <ZoomIn className="w-3 h-3" />
                              </span>
                            </div>
                            <div className="grid grid-cols-3 divide-x divide-slate-800 bg-slate-950/95 px-1 py-1 text-center text-[9px] font-mono font-bold text-cyan-200/90">
                              <span>{picto.phases[0]}</span>
                              <span>{picto.phases[1]}</span>
                              <span>{picto.phases[2]}</span>
                            </div>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Full-Size 3-Frame Pictograph Lightbox Modal */}
      {zoomPictograph && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomPictograph(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl overflow-hidden bg-[#0b1324] border border-cyan-400/45 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-950 border-b border-cyan-500/25 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white">{zoomPictograph.name}</h4>
                <p className="text-xs text-slate-400">{zoomPictograph.cue}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomPictograph(null)}
                aria-label="Close pictograph preview"
                className="p-1.5 rounded-lg bg-slate-900 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={zoomPictograph.info.imageUrl}
              alt={zoomPictograph.info.alt}
              className="w-full h-auto object-contain bg-[#0b1324]"
            />
            <div className="grid grid-cols-3 divide-x divide-slate-800 bg-slate-950 px-3 py-2 text-center text-xs font-mono font-bold text-cyan-200">
              <span>{zoomPictograph.info.phases[0]}</span>
              <span>{zoomPictograph.info.phases[1]}</span>
              <span>{zoomPictograph.info.phases[2]}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
