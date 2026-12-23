import type { NutritionMeal, WorkoutDay, WorkoutExercise } from '../types/domain';

export type WorkoutFocusTag =
  | 'Lower-Half Power'
  | 'Rotational Core'
  | 'Upper & Pressing'
  | 'Arm Care & Velo'
  | 'Bat Speed & Grip'
  | 'Catching Quickness'
  | 'Speed & Agility'
  | 'Mobility & Recovery';

export interface LibraryExerciseItem {
  id: string;
  name: string;
  focusTag: WorkoutFocusTag;
  category: WorkoutExercise['category'];
  sets: number;
  reps: string;
  loadNote: string;
  cue: string;
}

export interface WorkoutTemplatePreset {
  id: string;
  title: string;
  subtitle: string;
  days: Omit<WorkoutDay, 'id'>[];
}

export type NutritionFocusTag =
  | 'Pre-Workout / Pre-Game'
  | 'Post-Lift Recovery'
  | 'High-Protein Meals'
  | 'Weight-Gain Shakes'
  | 'Dugout Snacks'
  | 'Hydration & Electrolytes';

export interface LibraryMealItem {
  id: string;
  focusTag: NutritionFocusTag;
  timing: string;
  title: string;
  items: string[];
  notes: string;
}

export interface NutritionGoalPreset {
  id: string;
  label: string;
  subtitle: string;
  buildTargets: (weightLbs: number) => {
    calories: number;
    proteinG: number;
    carbsG: number;
    hydrationOz: number;
    coachNotes: string;
  };
}

/**
 * Modular Coach Click-to-Build Workout Exercise Library.
 * Designed so the coach's full custom master catalog can be dropped right into this array.
 */
export const WORKOUT_LIBRARY: LibraryExerciseItem[] = [
  // Lower-Half Power
  {
    id: 'lib-trap-dl',
    name: 'Trap Bar Deadlift (Explosive Concentric)',
    focusTag: 'Lower-Half Power',
    category: 'strength',
    sets: 4,
    reps: '4',
    loadNote: '75–82% 1RM',
    cue: 'Drive the floor away hard; crisp hip lock at top.',
  },
  {
    id: 'lib-rfess',
    name: 'Rear-Foot Elevated Split Squat',
    focusTag: 'Lower-Half Power',
    category: 'strength',
    sets: 3,
    reps: '6 / leg',
    loadNote: 'Moderate-Heavy DBs',
    cue: 'Control the descent into front hip, drive straight up without knee cave.',
  },
  {
    id: 'lib-front-squat',
    name: 'Front Squat (Front-Side Block Builder)',
    focusTag: 'Lower-Half Power',
    category: 'strength',
    sets: 4,
    reps: '5',
    loadNote: '72–78% 1RM',
    cue: 'Elbows high, brace core tight, explode through the sticking point.',
  },
  {
    id: 'lib-rdl',
    name: 'Barbell / DB Romanian Deadlift (RDL)',
    focusTag: 'Lower-Half Power',
    category: 'strength',
    sets: 3,
    reps: '8',
    loadNote: 'Controlled 3s eccentric',
    cue: 'Hinge hips back cleanly to load hamstrings & glutes like your rear-hip coil.',
  },
  {
    id: 'lib-lateral-bound',
    name: 'Lateral Skater Bound to Stick',
    focusTag: 'Lower-Half Power',
    category: 'quickness',
    sets: 3,
    reps: '5 / side',
    loadNote: 'Max intent',
    cue: 'Load rear hip, explode laterally, stick the front-leg block quietly.',
  },
  // Rotational Core
  {
    id: 'lib-mb-scoop',
    name: 'Rotational Med-Ball Scoop Toss',
    focusTag: 'Rotational Core',
    category: 'quickness',
    sets: 4,
    reps: '6 / side',
    loadNote: '6–8 lb Med Ball',
    cue: 'Fire hips ahead of chest; keep lead leg firm into the block.',
  },
  {
    id: 'lib-pallof',
    name: 'Heavy Cable Pallof Anti-Rotation Press',
    focusTag: 'Rotational Core',
    category: 'strength',
    sets: 3,
    reps: '10 / side',
    loadNote: '2s pause at full extension',
    cue: 'Lock ribs down; resist trunk rotation to build kinetic stiffness.',
  },
  {
    id: 'lib-mb-shotput',
    name: 'Step-Behind Med-Ball Shot Put',
    focusTag: 'Rotational Core',
    category: 'quickness',
    sets: 3,
    reps: '5 / side',
    loadNote: '6 lb Med Ball',
    cue: 'Stay stacked over rear hip down the stride, then whip torso violently.',
  },
  {
    id: 'lib-cable-chop',
    name: 'Half-Kneeling High-to-Low Cable Chop',
    focusTag: 'Rotational Core',
    category: 'strength',
    sets: 3,
    reps: '8 / side',
    loadNote: 'Explosive pull, slow return',
    cue: 'Keep hips square while driving obliques across the ribcage.',
  },
  // Upper & Pressing
  {
    id: 'lib-landmine-press',
    name: 'Half-Kneeling Landmine Press',
    focusTag: 'Upper & Pressing',
    category: 'strength',
    sets: 3,
    reps: '8 / side',
    loadNote: 'RPE 8',
    cue: 'Punch upward with full scapular upward rotation—shoulder-safe pressing.',
  },
  {
    id: 'lib-db-bench',
    name: 'Neutral-Grip DB Bench Press',
    focusTag: 'Upper & Pressing',
    category: 'strength',
    sets: 3,
    reps: '8',
    loadNote: 'RPE 8',
    cue: 'Neutral palms protect anterior shoulder capsule; drive bar speed.',
  },
  {
    id: 'lib-cs-row',
    name: 'Chest-Supported DB Row',
    focusTag: 'Upper & Pressing',
    category: 'strength',
    sets: 4,
    reps: '10',
    loadNote: '1s squeeze at top',
    cue: 'Build upper-back braking power to decelerate throwing arm safely.',
  },
  {
    id: 'lib-pullups',
    name: 'Weighted / Strict Pull-Ups',
    focusTag: 'Upper & Pressing',
    category: 'strength',
    sets: 3,
    reps: '6–8',
    loadNote: 'Bodyweight or +15–25 lbs',
    cue: 'Full hang to chest-to-bar; drive elbows toward back pockets.',
  },
  // Arm Care & Velocity
  {
    id: 'lib-jbands',
    name: 'External Rotation J-Band Series (90/90 & Side)',
    focusTag: 'Arm Care & Velo',
    category: 'arm_care',
    sets: 2,
    reps: '15 / move',
    loadNote: 'Light-Medium Band',
    cue: 'Slow controlled tempo; zero shrugging—wake up posterior cuff.',
  },
  {
    id: 'lib-plyo-rebound',
    name: '90/90 Reverse-Throw Plyo Ball Rebounds',
    focusTag: 'Arm Care & Velo',
    category: 'arm_care',
    sets: 3,
    reps: '10',
    loadNote: '1–2 lb Plyo Ball',
    cue: 'Train eccentric cuff deceleration right in throwing slot.',
  },
  {
    id: 'lib-scaption',
    name: 'DB Scaption Raises + Prone Y-T-W',
    focusTag: 'Arm Care & Velo',
    category: 'arm_care',
    sets: 2,
    reps: '12 each',
    loadNote: '5–10 lb DBs',
    cue: 'Thumbs up at 30° angle; squeeze lower traps cleanly.',
  },
  // Bat Speed & Grip
  {
    id: 'lib-farmer-carry',
    name: 'Heavy Farmer Carries',
    focusTag: 'Bat Speed & Grip',
    category: 'strength',
    sets: 3,
    reps: '40 yds',
    loadNote: 'Heavy DBs / Trap Bar',
    cue: 'Crush the handles, stay tall through torso, zero leaning.',
  },
  {
    id: 'lib-rice-bucket',
    name: 'Rice Bucket Forearm & Finger Conditioning',
    focusTag: 'Bat Speed & Grip',
    category: 'arm_care',
    sets: 2,
    reps: '60 sec',
    loadNote: 'Continuous burn',
    cue: 'Opens, closes, wrist circles & digs for barrel control & spin.',
  },
  {
    id: 'lib-plate-pinch',
    name: 'Bumper Plate Pinch Holds',
    focusTag: 'Bat Speed & Grip',
    category: 'strength',
    sets: 3,
    reps: '30 sec',
    loadNote: '25–35 lb plates',
    cue: 'Keep thumb & fingers locked—direct carryover to late bat-whip.',
  },
  // Catching Quickness
  {
    id: 'lib-crouch-replace',
    name: 'Low-Stance Foot-Replace & Stay-Down Drill',
    focusTag: 'Catching Quickness',
    category: 'quickness',
    sets: 4,
    reps: '6 reps',
    loadNote: 'Keep head under bar/tape line',
    cue: 'Replace right foot cleanly without popping hips tall.',
  },
  {
    id: 'lib-crouch-jump',
    name: 'Crouch-to-Broad-Jump Explosive Transfer',
    focusTag: 'Catching Quickness',
    category: 'quickness',
    sets: 3,
    reps: '5',
    loadNote: 'Max horizontal gain',
    cue: 'Drive forward out of receiving stance, not straight up.',
  },
  // Speed & Agility
  {
    id: 'lib-10yd-sprint',
    name: '10-Yard First-Step Acceleration Starts',
    focusTag: 'Speed & Agility',
    category: 'quickness',
    sets: 5,
    reps: '10 yds',
    loadNote: 'Full 90s rest',
    cue: 'Low shin angle, violent arm punch, push the turf backward.',
  },
  {
    id: 'lib-pogo-hops',
    name: 'Ankle-Stiffness Pogo Hops',
    focusTag: 'Speed & Agility',
    category: 'quickness',
    sets: 3,
    reps: '12 contacts',
    loadNote: 'Minimal ground time',
    cue: 'Pop off the balls of feet like springs; stiff ankles transfer force.',
  },
  // Mobility & Recovery
  {
    id: 'lib-9090-hip',
    name: '90/90 Hip Internal/External Rotation Switches',
    focusTag: 'Mobility & Recovery',
    category: 'mobility',
    sets: 2,
    reps: '8 / side',
    loadNote: 'Controlled breath',
    cue: 'Unlocks deep rear-hip coil without low-back compensation.',
  },
  {
    id: 'lib-tspine',
    name: 'Open-Book Thoracic Spine Rotations',
    focusTag: 'Mobility & Recovery',
    category: 'mobility',
    sets: 2,
    reps: '10 / side',
    loadNote: 'Exhale at end-range',
    cue: 'Keeps top knee pinned so upper back creates real hip-shoulder separation.',
  },
];

export const WORKOUT_TEMPLATES: WorkoutTemplatePreset[] = [
  {
    id: 'tpl-exit-velo',
    title: 'Exit Velo & Power Transfer Block',
    subtitle: 'Lower-half force, front-side block, rotational whip & grip',
    days: [
      {
        dayLabel: 'Day 1 — Lower-Half & Rotational Whip',
        focus: 'Rear-Hip Load + Front-Side Block',
        exercises: [
          {
            id: 'tpl-ev-1',
            name: 'Trap Bar Deadlift (Explosive Concentric)',
            category: 'strength',
            sets: 4,
            reps: '4',
            loadNote: '78% 1RM',
            cue: 'Explode off the floor; build ground reaction force.',
            completedDates: [],
          },
          {
            id: 'tpl-ev-2',
            name: 'Rotational Med-Ball Scoop Toss',
            category: 'quickness',
            sets: 4,
            reps: '6 / side',
            loadNote: '6–8 lb MB',
            cue: 'Lead leg firms up cleanly into release.',
            completedDates: [],
          },
          {
            id: 'tpl-ev-3',
            name: 'Rear-Foot Elevated Split Squat',
            category: 'strength',
            sets: 3,
            reps: '6 / leg',
            loadNote: 'Heavy DBs',
            cue: 'Control depth, drive straight up.',
            completedDates: [],
          },
          {
            id: 'tpl-ev-4',
            name: 'Heavy Farmer Carries',
            category: 'strength',
            sets: 3,
            reps: '40 yds',
            loadNote: 'Heavy',
            cue: 'Crush handles for late barrel whip.',
            completedDates: [],
          },
        ],
      },
      {
        dayLabel: 'Day 2 — Upper Armor, Separation & Speed',
        focus: 'Torso Coil + First-Step Quickness',
        exercises: [
          {
            id: 'tpl-ev-5',
            name: 'Open-Book Thoracic Spine Rotations',
            category: 'mobility',
            sets: 2,
            reps: '10 / side',
            loadNote: 'Warm-up',
            cue: 'Maximize clean hip-shoulder separation.',
            completedDates: [],
          },
          {
            id: 'tpl-ev-6',
            name: 'Half-Kneeling Landmine Press',
            category: 'strength',
            sets: 3,
            reps: '8 / side',
            loadNote: 'RPE 8',
            cue: 'Punch cleanly through full reach.',
            completedDates: [],
          },
          {
            id: 'tpl-ev-7',
            name: 'Chest-Supported DB Row',
            category: 'strength',
            sets: 4,
            reps: '10',
            loadNote: '1s pause',
            cue: 'Build upper-back stability.',
            completedDates: [],
          },
          {
            id: 'tpl-ev-8',
            name: '10-Yard First-Step Acceleration Starts',
            category: 'quickness',
            sets: 5,
            reps: '10 yds',
            loadNote: 'Full recovery',
            cue: 'Low shin angle, violent drive.',
            completedDates: [],
          },
        ],
      },
    ],
  },
  {
    id: 'tpl-pitcher-velo',
    title: 'Pitching Velocity & Arm Armor Block',
    subtitle: 'Slope drive, front-leg block, scap/cuff durability & separation',
    days: [
      {
        dayLabel: 'Day 1 — Mound Drive & Arm Armor',
        focus: 'Posterior Chain + Cuff Durability',
        exercises: [
          {
            id: 'tpl-pv-1',
            name: 'External Rotation J-Band Series (90/90 & Side)',
            category: 'arm_care',
            sets: 2,
            reps: '15 / move',
            loadNote: 'Band',
            cue: 'Zero shrugging—activate posterior cuff.',
            completedDates: [],
          },
          {
            id: 'tpl-pv-2',
            name: 'Trap Bar Deadlift (Explosive Concentric)',
            category: 'strength',
            sets: 4,
            reps: '4',
            loadNote: '80% 1RM',
            cue: 'Max bar speed off the ground.',
            completedDates: [],
          },
          {
            id: 'tpl-pv-3',
            name: 'Lateral Skater Bound to Stick',
            category: 'quickness',
            sets: 3,
            reps: '5 / side',
            loadNote: 'Max intent',
            cue: 'Load back hip and stick front-leg block.',
            completedDates: [],
          },
          {
            id: 'tpl-pv-4',
            name: '90/90 Reverse-Throw Plyo Ball Rebounds',
            category: 'arm_care',
            sets: 3,
            reps: '10',
            loadNote: '1–2 lb Plyo',
            cue: 'Train late-phase arm deceleration.',
            completedDates: [],
          },
        ],
      },
    ],
  },
  {
    id: 'tpl-catcher-pop',
    title: 'Catcher Pop-Time & Quickness Block',
    subtitle: 'Low-hip crouch stamina, foot-replace speed & compact arm strength',
    days: [
      {
        dayLabel: 'Day 1 — Receiving Stance Power & Transfer Speed',
        focus: 'Stay-Down Hips + Explosive Throw-Down',
        exercises: [
          {
            id: 'tpl-cp-1',
            name: '90/90 Hip Internal/External Rotation Switches',
            category: 'mobility',
            sets: 2,
            reps: '8 / side',
            loadNote: 'Warm-up',
            cue: 'Deep athletic receiving hip mobility.',
            completedDates: [],
          },
          {
            id: 'tpl-cp-2',
            name: 'Low-Stance Foot-Replace & Stay-Down Drill',
            category: 'quickness',
            sets: 4,
            reps: '6 reps',
            loadNote: 'Max exchange speed',
            cue: 'Stay low—drive forward instead of popping up.',
            completedDates: [],
          },
          {
            id: 'tpl-cp-3',
            name: 'Front Squat (Front-Side Block Builder)',
            category: 'strength',
            sets: 4,
            reps: '5',
            loadNote: '75% 1RM',
            cue: 'Builds quad stamina & firm front throw block.',
            completedDates: [],
          },
          {
            id: 'tpl-cp-4',
            name: 'Crouch-to-Broad-Jump Explosive Transfer',
            category: 'quickness',
            sets: 3,
            reps: '5',
            loadNote: 'Max horizontal gain',
            cue: 'Direct carryover to sub-1.95s pop time.',
            completedDates: [],
          },
        ],
      },
    ],
  },
];

export const NUTRITION_GOAL_PRESETS: NutritionGoalPreset[] = [
  {
    id: 'nut-lean-mass',
    label: 'Lean Muscle & Weight Gain',
    subtitle: '+400 kcal surplus · high protein & recovery carbs',
    buildTargets: (w) => ({
      calories: Math.round(w * 19.5),
      proteinG: Math.round(w * 1.05),
      carbsG: Math.round(w * 2.55),
      hydrationOz: Math.max(96, Math.round(w * 0.65)),
      coachNotes:
        'Hit every meal window + evening recovery shake. Never skip breakfast or post-lift protein if you want lean mass & velo gains.',
    }),
  },
  {
    id: 'nut-gameday',
    label: 'Game-Day High Energy',
    subtitle: 'Clean fast-digesting carbs + electrolyte hydration',
    buildTargets: (w) => ({
      calories: Math.round(w * 17.5),
      proteinG: Math.round(w * 0.95),
      carbsG: Math.round(w * 2.4),
      hydrationOz: Math.max(110, Math.round(w * 0.72)),
      coachNotes:
        'Prioritize easy-to-digest carbs 2–3 hours pre-game, sip electrolytes between innings, and refuel within 30 minutes after final out.',
    }),
  },
  {
    id: 'nut-recomp',
    label: 'Athletic Body Recomp',
    subtitle: 'High protein, clean whole foods, sharp body composition',
    buildTargets: (w) => ({
      calories: Math.round(w * 15.2),
      proteinG: Math.round(w * 1.1),
      carbsG: Math.round(w * 1.65),
      hydrationOz: Math.max(100, Math.round(w * 0.68)),
      coachNotes:
        'Anchor every plate with 35–45g lean protein, time carbs around lifts & cage sessions, and keep hydration high all day.',
    }),
  },
  {
    id: 'nut-hydration',
    label: 'Tournament / Heat Hydration',
    subtitle: 'Multi-game stamina, sodium/potassium & fast recovery',
    buildTargets: (w) => ({
      calories: Math.round(w * 18.2),
      proteinG: Math.round(w * 0.95),
      carbsG: Math.round(w * 2.6),
      hydrationOz: Math.max(128, Math.round(w * 0.8)),
      coachNotes:
        'Pre-load 24 oz water + electrolytes the night before & morning of games. Hit quick carbs + fluids between doubleheader games.',
    }),
  },
];

export const NUTRITION_MEAL_LIBRARY: LibraryMealItem[] = [
  {
    id: 'meal-lib-pre-bp',
    focusTag: 'Pre-Workout / Pre-Game',
    timing: '90 Min Pre-Game / Cage',
    title: 'Clean Game-Day Energy Plate',
    items: ['6 oz grilled chicken or turkey breast', '1.5 cups jasmine rice', '1 banana + pinch of sea salt', '20 oz water + electrolytes'],
    notes: 'Fast-digesting glycogen fuel with zero stomach heaviness.',
  },
  {
    id: 'meal-lib-morning-oats',
    focusTag: 'Pre-Workout / Pre-Game',
    timing: 'Breakfast (7:00 AM)',
    title: 'Power Athlete Breakfast',
    items: ['3 whole eggs + 3 egg whites', '1 cup oats with berries & raw honey', '16 oz water on waking'],
    notes: 'Sets protein synthesis and stable energy before school or morning cage work.',
  },
  {
    id: 'meal-lib-post-shake',
    focusTag: 'Post-Lift Recovery',
    timing: 'Within 30 Min Post-Lift',
    title: 'Rapid Muscle & Arm Repair Shake',
    items: ['30–40g whey isolate protein', '1 frozen banana + 1 cup tart cherry or berry blend', '5g creatine monohydrate (if approved)', '16 oz milk or water'],
    notes: 'Accelerates muscle rebuild & lowers throwing-arm inflammation.',
  },
  {
    id: 'meal-lib-post-bowl',
    focusTag: 'Post-Lift Recovery',
    timing: 'Post-Workout Meal',
    title: 'Steak / Salmon Recovery Bowl',
    items: ['7 oz lean flank steak or wild salmon', '1.5 cups sweet potato or white rice', 'Avocado slices + roasted greens'],
    notes: 'Iron, omega-3s, and quality carbs to replenish heavy lower-body lifts.',
  },
  {
    id: 'meal-lib-lunch-wrap',
    focusTag: 'High-Protein Meals',
    timing: 'Lunch (12:30 PM)',
    title: 'Double-Protein Clubhouse Wrap',
    items: ['6–8 oz turkey or grilled chicken', 'Whole-grain wrap + spinach & avocado', 'Greek yogurt cup + apple', '24 oz water'],
    notes: 'Easy school/travel lunch packing 45g+ clean protein.',
  },
  {
    id: 'meal-lib-gain-shake',
    focusTag: 'Weight-Gain Shakes',
    timing: 'Evening / Before Bed',
    title: '900-Calorie Clean Mass Shake',
    items: ['2 scoops whey or casein protein', '2 tbsp natural peanut or almond butter', '1 cup oats + 1 banana', '16 oz whole milk'],
    notes: 'Easy way for tall, lean ballplayers to add clean strength pounds.',
  },
  {
    id: 'meal-lib-dugout',
    focusTag: 'Dugout Snacks',
    timing: 'Between Games / Innings',
    title: 'Dugout Quick-Fuel Pack',
    items: ['PB&J on sourdough or honey stinger waffle', 'Beef jerky or Chomps stick', 'Mandarin oranges / apple slices', 'Electrolyte mix'],
    notes: 'Sustains bat speed and late-inning pitching velo in doubleheaders.',
  },
  {
    id: 'meal-lib-hydro',
    focusTag: 'Hydration & Electrolytes',
    timing: 'All Day Protocol',
    title: 'Daily Electrolyte & Hydration Anchor',
    items: ['20 oz water immediately upon waking', '1 electrolyte packet (sodium/potassium/magnesium) pre-practice', 'Refill 32 oz bottle 3× daily'],
    notes: 'Even 2% dehydration drops rotational power and reaction time.',
  },
];

export function libraryMealToPlanMeal(item: LibraryMealItem): NutritionMeal {
  return {
    id: `meal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timing: item.timing,
    title: item.title,
    items: [...item.items],
    notes: item.notes,
  };
}

export function libraryExerciseToPlanExercise(item: LibraryExerciseItem): WorkoutExercise {
  return {
    id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    category: item.category,
    sets: item.sets,
    reps: item.reps,
    loadNote: item.loadNote,
    cue: item.cue,
    completedDates: [],
  };
}
