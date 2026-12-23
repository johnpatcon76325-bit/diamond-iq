import React, { useMemo, useState } from 'react';
import {
  Apple,
  CheckCircle2,
  Circle,
  Droplets,
  Edit3,
  Flame,
  Library,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { NutritionMeal, NutritionPlan } from '../../types/domain';
import { formatLocalDateKey } from '../../data/quoteBank';
import {
  libraryMealToPlanMeal,
  NUTRITION_GOAL_PRESETS,
  NUTRITION_MEAL_LIBRARY,
  type LibraryMealItem,
  type NutritionFocusTag,
  type NutritionGoalPreset,
} from '../../data/coachingLibrary';

interface NutritionTabProps {
  plan: NutritionPlan;
  isCoach: boolean;
  studentWeightLbs?: number;
  onSavePlan: (plan: NutritionPlan) => Promise<void>;
}

const MEAL_FOCUS_TAGS: ('All' | NutritionFocusTag)[] = [
  'All',
  'Pre-Workout / Pre-Game',
  'Post-Lift Recovery',
  'High-Protein Meals',
  'Weight-Gain Shakes',
  'Dugout Snacks',
  'Hydration & Electrolytes',
];

export const NutritionTab: React.FC<NutritionTabProps> = ({
  plan,
  isCoach,
  studentWeightLbs = 175,
  onSavePlan,
}) => {
  const today = formatLocalDateKey();
  const checkedToday = plan.dailyCheckoffs[today] ?? [];

  const [showMealLibrary, setShowMealLibrary] = useState(false);
  const [mealFilter, setMealFilter] = useState<'All' | NutritionFocusTag>('All');
  const [notice, setNotice] = useState<string | null>(null);

  const [editingTargets, setEditingTargets] = useState(false);
  const [calories, setCalories] = useState(String(plan.targets.calories));
  const [proteinG, setProteinG] = useState(String(plan.targets.proteinG));
  const [carbsG, setCarbsG] = useState(String(plan.targets.carbsG));
  const [hydrationOz, setHydrationOz] = useState(String(plan.targets.hydrationOz));
  const [coachNotes, setCoachNotes] = useState(plan.coachNotes);

  const [showMealForm, setShowMealForm] = useState(false);
  const [mealTiming, setMealTiming] = useState('');
  const [mealTitle, setMealTitle] = useState('');
  const [mealItems, setMealItems] = useState('');
  const [mealNotes, setMealNotes] = useState('');

  // Inline meal editing
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editTiming, setEditTiming] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editItems, setEditItems] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const filteredMeals = useMemo(() => {
    return NUTRITION_MEAL_LIBRARY.filter(
      (m) => mealFilter === 'All' || m.focusTag === mealFilter
    );
  }, [mealFilter]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const toggleMealToday = async (mealId: string) => {
    const nextIds = checkedToday.includes(mealId)
      ? checkedToday.filter((id) => id !== mealId)
      : [...checkedToday, mealId];
    await onSavePlan({
      ...plan,
      dailyCheckoffs: { ...plan.dailyCheckoffs, [today]: nextIds },
    });
  };

  const handleApplyGoalPreset = async (preset: NutritionGoalPreset) => {
    const built = preset.buildTargets(studentWeightLbs);
    setCalories(String(built.calories));
    setProteinG(String(built.proteinG));
    setCarbsG(String(built.carbsG));
    setHydrationOz(String(built.hydrationOz));
    setCoachNotes(built.coachNotes);
    await onSavePlan({
      ...plan,
      targets: {
        calories: built.calories,
        proteinG: built.proteinG,
        carbsG: built.carbsG,
        hydrationOz: built.hydrationOz,
      },
      coachNotes: built.coachNotes,
    });
    flashNotice(`Applied "${preset.label}" for ${studentWeightLbs} lbs`);
  };

  const handleQuickAddMeal = async (item: LibraryMealItem) => {
    const created = libraryMealToPlanMeal(item);
    await onSavePlan({ ...plan, meals: [...plan.meals, created] });
    flashNotice(`Added "${item.title}"`);
  };

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSavePlan({
      ...plan,
      targets: {
        calories: Number(calories) || 2800,
        proteinG: Number(proteinG) || 160,
        carbsG: Number(carbsG) || 350,
        hydrationOz: Number(hydrationOz) || 100,
      },
      coachNotes,
    });
    setEditingTargets(false);
    flashNotice('Daily targets saved');
  };

  const handleAddMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealTitle.trim()) return;
    const meal: NutritionMeal = {
      id: `meal-${Date.now()}`,
      timing: mealTiming.trim() || 'Daily Fuel',
      title: mealTitle.trim(),
      items: mealItems
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      notes: mealNotes.trim() || 'Hit consistent timing for energy & recovery.',
    };
    await onSavePlan({ ...plan, meals: [...plan.meals, meal] });
    setMealTiming('');
    setMealTitle('');
    setMealItems('');
    setMealNotes('');
    setShowMealForm(false);
  };

  const startEditMeal = (meal: NutritionMeal) => {
    setEditingMealId(meal.id);
    setEditTiming(meal.timing);
    setEditTitle(meal.title);
    setEditItems(meal.items.join(', '));
    setEditNotes(meal.notes);
  };

  const handleSaveEditMeal = async (e: React.FormEvent, mealId: string) => {
    e.preventDefault();
    await onSavePlan({
      ...plan,
      meals: plan.meals.map((m) =>
        m.id !== mealId
          ? m
          : {
              ...m,
              timing: editTiming.trim() || m.timing,
              title: editTitle.trim() || m.title,
              items: editItems
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              notes: editNotes.trim(),
            }
      ),
    });
    setEditingMealId(null);
  };

  const handleRemoveMeal = async (mealId: string) => {
    await onSavePlan({
      ...plan,
      meals: plan.meals.filter((m) => m.id !== mealId),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Apple className="w-5 h-5 text-emerald-400" />
            Athlete Fueling & Nutrition Plan
          </h2>
          <p className="text-xs text-slate-400">
            Checking off daily fuel blocks updates your Nutrition & Strength milestone slice automatically.
          </p>
        </div>
        {isCoach && (
          <div className="flex flex-wrap items-center gap-2">
            {notice && <span className="text-xs font-mono font-bold text-emerald-300">{notice}</span>}
            <button
              type="button"
              onClick={() => setShowMealLibrary((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                showMealLibrary
                  ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                  : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/30'
              }`}
            >
              <Library className="w-4 h-4" />
              Click-to-Build Fuel Library
            </button>
            <button
              type="button"
              onClick={() => setEditingTargets((v) => !v)}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-white"
            >
              Edit Targets & Presets
            </button>
            <button
              type="button"
              onClick={() => setShowMealForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-bold text-emerald-200"
            >
              <Plus className="w-4 h-4" />
              Custom Meal
            </button>
          </div>
        )}
      </div>

      {/* Daily Targets Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="hud-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-400" /> Daily Calories
          </div>
          <div className="text-2xl font-black text-white mt-1">{plan.targets.calories}</div>
          <div className="text-[11px] text-slate-500">kcal / day</div>
        </div>
        <div className="hud-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Protein Target</div>
          <div className="text-2xl font-black text-emerald-300 mt-1">{plan.targets.proteinG}g</div>
          <div className="text-[11px] text-slate-500">muscle & arm repair</div>
        </div>
        <div className="hud-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Carbohydrates</div>
          <div className="text-2xl font-black text-cyan-300 mt-1">{plan.targets.carbsG}g</div>
          <div className="text-[11px] text-slate-500">explosive cage fuel</div>
        </div>
        <div className="hud-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5 text-sky-400" /> Hydration
          </div>
          <div className="text-2xl font-black text-sky-300 mt-1">{plan.targets.hydrationOz} oz</div>
          <div className="text-[11px] text-slate-500">water + electrolytes</div>
        </div>
      </div>

      {/* Coach 1-Click Goal Presets + Manual Macro Target Editor */}
      {editingTargets && isCoach && (
        <div className="hud-panel rounded-2xl p-4 space-y-4 border-emerald-400/35">
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              1-Click Goal Presets (Auto-Scaled for {studentWeightLbs} lbs)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {NUTRITION_GOAL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyGoalPreset(preset)}
                  className="text-left rounded-xl bg-slate-950/90 border border-slate-800 hover:border-emerald-400/50 p-3 transition"
                >
                  <div className="text-xs font-bold text-white">{preset.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{preset.subtitle}</div>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveTargets} className="space-y-3 pt-2 border-t border-slate-800">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label className="text-[11px] text-slate-300 block">
                Calories
                <input
                  type="number"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-[11px] text-slate-300 block">
                Protein (g)
                <input
                  type="number"
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-[11px] text-slate-300 block">
                Carbs (g)
                <input
                  type="number"
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-[11px] text-slate-300 block">
                Hydration (oz)
                <input
                  type="number"
                  value={hydrationOz}
                  onChange={(e) => setHydrationOz(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </label>
            </div>
            <input
              type="text"
              value={coachNotes}
              onChange={(e) => setCoachNotes(e.target.value)}
              placeholder="Coach nutrition notes"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs px-4 py-2"
            >
              Save Custom Targets
            </button>
          </form>
        </div>
      )}

      {/* Coach Click-to-Build Fuel & Meal Library Drawer */}
      {isCoach && showMealLibrary && (
        <div className="hud-panel rounded-2xl p-4 space-y-3 border-emerald-400/40">
          <div>
            <h3 className="text-sm font-bold text-emerald-200 flex items-center gap-1.5">
              <Library className="w-4 h-4 text-emerald-400" />
              Click-to-Build Baseball Nutrition & Fueling Library
            </h3>
            <p className="text-[11px] text-slate-400">
              Filter by fueling window or goal and click <strong>+ Add to Plan</strong> to tailor this athlete’s daily meal schedule.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MEAL_FOCUS_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setMealFilter(tag)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                  mealFilter === tag
                    ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                    : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-400/50'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredMeals.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-slate-950/90 border border-slate-800 hover:border-emerald-400/45 p-3 flex flex-col justify-between gap-2 transition"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    {item.timing}
                  </div>
                  <div className="text-xs font-bold text-white mt-0.5">{item.title}</div>
                  <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-400">
                    {item.items.slice(0, 3).map((it, idx) => (
                      <li key={idx}>• {it}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => handleQuickAddMeal(item)}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-400 hover:text-slate-950 border border-emerald-400/40 py-1.5 text-[11px] font-bold text-emerald-100 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add to Plan
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Custom Meal Form */}
      {showMealForm && isCoach && (
        <form onSubmit={handleAddMeal} className="hud-panel rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-2">
          <input
            type="text"
            value={mealTiming}
            onChange={(e) => setMealTiming(e.target.value)}
            placeholder="Timing (e.g. Pre-Game)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            required
            value={mealTitle}
            onChange={(e) => setMealTitle(e.target.value)}
            placeholder="Meal title"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={mealItems}
            onChange={(e) => setMealItems(e.target.value)}
            placeholder="Items (comma separated)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <button type="submit" className="rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs py-2">
            Add Meal
          </button>
          <input
            type="text"
            value={mealNotes}
            onChange={(e) => setMealNotes(e.target.value)}
            placeholder="Optional coach note (e.g. eat 90 min before first pitch)"
            className="md:col-span-4 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
        </form>
      )}

      {plan.coachNotes && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-4 py-3 text-xs text-emerald-100">
          <strong>Coach Fueling Note:</strong> {plan.coachNotes}
        </div>
      )}

      {/* Meal Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plan.meals.map((meal) => {
          const done = checkedToday.includes(meal.id);
          const isEditingThis = editingMealId === meal.id;
          return (
            <div
              key={meal.id}
              className={`hud-panel rounded-2xl p-4 space-y-3 border transition ${
                done ? 'border-emerald-400/50 bg-emerald-500/10' : ''
              }`}
            >
              {isEditingThis && isCoach ? (
                <form onSubmit={(e) => handleSaveEditMeal(e, meal.id)} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editTiming}
                      onChange={(e) => setEditTiming(e.target.value)}
                      placeholder="Timing"
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-emerald-200"
                    />
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Meal Title"
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={editItems}
                    onChange={(e) => setEditItems(e.target.value)}
                    placeholder="Items (comma separated)"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Notes"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMealId(null)}
                      className="rounded-lg bg-slate-800 px-3 py-1 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-500 text-slate-950 font-bold px-3 py-1 text-xs"
                    >
                      Save Meal
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        {meal.timing}
                      </div>
                      <h3 className="text-base font-bold text-white">{meal.title}</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleMealToday(meal.id)}
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                          done
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                        <span>{done ? 'Hit Today' : 'Check Off'}</span>
                      </button>
                      {isCoach && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditMeal(meal)}
                            aria-label="Edit meal"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveMeal(meal.id)}
                            aria-label="Remove meal"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {meal.items.map((item, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  {meal.notes && <p className="text-[11px] text-slate-400">{meal.notes}</p>}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
