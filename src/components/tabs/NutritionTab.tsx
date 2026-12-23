import React, { useState } from 'react';
import { Apple, CheckCircle2, Circle, Droplets, Flame, Plus } from 'lucide-react';
import type { NutritionMeal, NutritionPlan } from '../../types/domain';
import { formatLocalDateKey } from '../../data/quoteBank';

interface NutritionTabProps {
  plan: NutritionPlan;
  isCoach: boolean;
  onSavePlan: (plan: NutritionPlan) => Promise<void>;
}

export const NutritionTab: React.FC<NutritionTabProps> = ({ plan, isCoach, onSavePlan }) => {
  const today = formatLocalDateKey();
  const checkedToday = plan.dailyCheckoffs[today] ?? [];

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

  const toggleMealToday = async (mealId: string) => {
    const nextIds = checkedToday.includes(mealId)
      ? checkedToday.filter((id) => id !== mealId)
      : [...checkedToday, mealId];
    await onSavePlan({
      ...plan,
      dailyCheckoffs: { ...plan.dailyCheckoffs, [today]: nextIds },
    });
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
      notes: 'Hit consistent timing for energy & recovery.',
    };
    await onSavePlan({ ...plan, meals: [...plan.meals, meal] });
    setMealTiming('');
    setMealTitle('');
    setMealItems('');
    setShowMealForm(false);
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
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditingTargets((v) => !v)}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-white"
            >
              Edit Daily Targets
            </button>
            <button
              type="button"
              onClick={() => setShowMealForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-200"
            >
              <Plus className="w-4 h-4" />
              Add Meal Block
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

      {editingTargets && isCoach && (
        <form onSubmit={handleSaveTargets} className="hud-panel rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <input type="number" value={calories} onChange={(e) => setCalories(e.target.value)} placeholder="Calories" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
            <input type="number" value={proteinG} onChange={(e) => setProteinG(e.target.value)} placeholder="Protein g" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
            <input type="number" value={carbsG} onChange={(e) => setCarbsG(e.target.value)} placeholder="Carbs g" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
            <input type="number" value={hydrationOz} onChange={(e) => setHydrationOz(e.target.value)} placeholder="Hydration oz" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          </div>
          <input
            type="text"
            value={coachNotes}
            onChange={(e) => setCoachNotes(e.target.value)}
            placeholder="Coach nutrition notes"
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <button type="submit" className="rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs px-4 py-2">
            Save Targets
          </button>
        </form>
      )}

      {showMealForm && isCoach && (
        <form onSubmit={handleAddMeal} className="hud-panel rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-2">
          <input type="text" value={mealTiming} onChange={(e) => setMealTiming(e.target.value)} placeholder="Timing (e.g. Pre-Game)" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          <input type="text" required value={mealTitle} onChange={(e) => setMealTitle(e.target.value)} placeholder="Meal title" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          <input type="text" value={mealItems} onChange={(e) => setMealItems(e.target.value)} placeholder="Items (comma separated)" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          <button type="submit" className="rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs py-2">
            Add Meal
          </button>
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
          return (
            <div
              key={meal.id}
              className={`hud-panel rounded-2xl p-4 space-y-3 border transition ${
                done ? 'border-emerald-400/50 bg-emerald-500/10' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {meal.timing}
                  </div>
                  <h3 className="text-base font-bold text-white">{meal.title}</h3>
                </div>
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
            </div>
          );
        })}
      </div>
    </div>
  );
};
