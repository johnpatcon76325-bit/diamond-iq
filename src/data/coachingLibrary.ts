import type {
  NutritionMeal,
  TrainingMethodology,
  WeekdayKey,
  WorkoutDay,
  WorkoutExercise,
} from '../types/domain';

export type WorkoutFocusTag =
  | 'Eye & Reflex'
  | 'Nature & Recovery'
  | 'Japanese Theory'
  | 'Turkish Theory'
  | 'Russian Theory'
  | 'American Strength'
  | 'Arm Care & Catching';

export interface LibraryExerciseItem {
  id: string;
  name: string;
  focusTag: WorkoutFocusTag;
  category: WorkoutExercise['category'];
  methodology: TrainingMethodology;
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

export const WEEKDAY_ORDER: { key: WeekdayKey; short: string; full: string }[] = [
  { key: 'mon', short: 'MON', full: 'Monday' },
  { key: 'tue', short: 'TUE', full: 'Tuesday' },
  { key: 'wed', short: 'WED', full: 'Wednesday' },
  { key: 'thu', short: 'THU', full: 'Thursday' },
  { key: 'fri', short: 'FRI', full: 'Friday' },
  { key: 'sat', short: 'SAT', full: 'Saturday' },
  { key: 'sun', short: 'SUN', full: 'Sunday' },
];

/**
 * Modular Coach Click-to-Build Workout Library combining Global Methodologies:
 * Eye & Reflex, Nature & Recovery, Japanese Theory, Turkish Theory, Russian Theory,
 * American Compound Strength, and Baseball Arm Care & Catching.
 */
export const WORKOUT_LIBRARY: LibraryExerciseItem[] = [
  // Eye & Reflex (Wednesday Specialty)
  {
    id: 'lib-colored-wall-ball',
    name: 'Colored Ball Wall-Reaction Toss & Call',
    focusTag: 'Eye & Reflex',
    category: 'vision_reflex',
    methodology: 'Vision/Reflex',
    sets: 4,
    reps: '90 sec',
    loadNote: '3–4 Colored Reaction / Racquet Balls',
    cue: 'Throw crisply off the wall, read & call out the color before snatching with soft hands (alternate L/R).',
  },
  {
    id: 'lib-pingpong-wall',
    name: 'Small Ping-Pong Ball Wall Rebound Tracking',
    focusTag: 'Eye & Reflex',
    category: 'vision_reflex',
    methodology: 'Vision/Reflex',
    sets: 4,
    reps: '60 sec',
    loadNote: 'Ping-Pong Balls · 6–8 ft from wall',
    cue: 'Track tiny high-speed ricochets with quiet head and razor-sharp eye lock; catch barehanded off the bounce.',
  },
  {
    id: 'lib-numbered-spin-ball',
    name: 'Numbered / Dot-Marked Ball Spin Recognition',
    focusTag: 'Eye & Reflex',
    category: 'vision_reflex',
    methodology: 'Vision/Reflex',
    sets: 3,
    reps: '15 reps',
    loadNote: 'Marked Tennis or Ping-Pong Balls',
    cue: 'Identify the number or colored dot mid-flight off the wall before contact—trains pitch-tunnel recognition.',
  },
  {
    id: 'lib-peripheral-wall-drop',
    name: 'Peripheral Vision Wall Flash & Two-Ball Catch',
    focusTag: 'Eye & Reflex',
    category: 'vision_reflex',
    methodology: 'Vision/Reflex',
    sets: 3,
    reps: '12 reps',
    loadNote: '2 Small Colored Balls',
    cue: 'Keep eyes locked on a center wall dot while reacting to outside-edge rebounds with rapid hand speed.',
  },

  // Nature & Active Recovery (Friday Specialty)
  {
    id: 'lib-nature-walk',
    name: 'Walk Through Nature (Unplugged Trail Reset)',
    focusTag: 'Nature & Recovery',
    category: 'nature_recovery',
    methodology: 'Nature/Recovery',
    sets: 1,
    reps: '35–45 min',
    loadNote: 'Outdoors · Phone Away · Nasal Breathing',
    cue: 'Step onto dirt trails, trees, or parkland. Slow nasal inhales, drop nervous-system stress, and clear the mind.',
  },
  {
    id: 'lib-barefoot-grass',
    name: 'Barefoot Grass Walk & Foot-Tripod Feel',
    focusTag: 'Nature & Recovery',
    category: 'nature_recovery',
    methodology: 'Nature/Recovery',
    sets: 1,
    reps: '10 min',
    loadNote: 'Natural Grass · Barefoot',
    cue: 'Feel heel, big toe, and pinky toe grip the earth—rebuilds intrinsic foot arches for explosive ground transfer.',
  },
  {
    id: 'lib-sunset-breathing-walk',
    name: 'Decompression Walk + 4-4-4-4 Box Breathing',
    focusTag: 'Nature & Recovery',
    category: 'nature_recovery',
    methodology: 'Nature/Recovery',
    sets: 1,
    reps: '20 min',
    loadNote: 'Easy Conversational Pace',
    cue: 'Synchronize 4-step inhale, 4-step hold, 4-step exhale to lower cortisol and prime deep recovery sleep.',
  },

  // Japanese Theory
  {
    id: 'lib-jp-shiko',
    name: 'Japanese Shiko Sumo Hip-Split & Ground Transfer',
    focusTag: 'Japanese Theory',
    category: 'mobility',
    methodology: 'Japanese',
    sets: 3,
    reps: '10 / side',
    loadNote: 'Barefoot or Flat Shoes · Slow Tempo',
    cue: 'Deep open-hip stance, lift smoothly to single-leg balance, stomp cleanly into the ground—builds effortless hip coil.',
  },
  {
    id: 'lib-jp-towel-rhythm',
    name: 'High-Rep Precision Towel Tempo & Kinetic Rhythm',
    focusTag: 'Japanese Theory',
    category: 'quickness',
    methodology: 'Japanese',
    sets: 3,
    reps: '20 swings/throws',
    loadNote: 'Towel or Bamboo Whip · Zero Tension',
    cue: 'Japanese repetition philosophy: stay loose, listen for the crisp whip crack at the exact point of extension.',
  },
  {
    id: 'lib-jp-single-leg-feel',
    name: 'Barefoot Single-Leg Balance & Stride Stability',
    focusTag: 'Japanese Theory',
    category: 'mobility',
    methodology: 'Japanese',
    sets: 3,
    reps: '40 sec / leg',
    loadNote: 'Barefoot · Eyes Open or Closed',
    cue: 'Root foot into the ground without wobbling; teaches total body control from load through foot-strike.',
  },
  {
    id: 'lib-jp-scap-flow',
    name: 'Japanese Scapular Glide & Full-Arc Shoulder Flow',
    focusTag: 'Japanese Theory',
    category: 'arm_care',
    methodology: 'Japanese',
    sets: 2,
    reps: '15 / arm',
    loadNote: 'Light Resistance or Bodyweight',
    cue: 'Continuous relaxed shoulder-blade circles and overhead reaches for elastic, injury-proof arm whip.',
  },

  // Turkish Theory
  {
    id: 'lib-tr-getup',
    name: 'Turkish Get-Up (Full-Body & Shoulder Armor)',
    focusTag: 'Turkish Theory',
    category: 'strength',
    methodology: 'Turkish',
    sets: 3,
    reps: '3 / side',
    loadNote: 'Moderate Kettlebell or DB',
    cue: 'Eyes stay locked on the bell overhead; pack the shoulder blade down and own every single transition.',
  },
  {
    id: 'lib-tr-mace-360',
    name: 'Heavy Club / Steel Mace 360° Shield Cast',
    focusTag: 'Turkish Theory',
    category: 'arm_care',
    methodology: 'Turkish',
    sets: 3,
    reps: '10 / direction',
    loadNote: '10–15 lb Club or Mace',
    cue: 'Ancient rotational strength: pull lats tight, cast cleanly behind spine, crush the grip for rotational armor.',
  },
  {
    id: 'lib-tr-bottoms-up',
    name: 'Half-Kneeling Bottoms-Up Kettlebell Press',
    focusTag: 'Turkish Theory',
    category: 'arm_care',
    methodology: 'Turkish',
    sets: 3,
    reps: '6 / side',
    loadNote: 'Light-Moderate KB Inverted',
    cue: 'Crush the handle to fire the rotator cuff reflexively; keep wrist stacked directly over elbow.',
  },
  {
    id: 'lib-tr-windmill',
    name: 'Kettlebell Windmill (Hip Hinge + Ribcage Unwind)',
    focusTag: 'Turkish Theory',
    category: 'mobility',
    methodology: 'Turkish',
    sets: 3,
    reps: '5 / side',
    loadNote: 'Light-Moderate KB Overhead',
    cue: 'Push back hip deep while rotating chest open—builds strong, mobile hip-shoulder separation.',
  },

  // Russian Theory
  {
    id: 'lib-ru-contrast',
    name: 'Russian Contrast Complex (Heavy Pull → Broad Jump)',
    focusTag: 'Russian Theory',
    category: 'quickness',
    methodology: 'Russian',
    sets: 4,
    reps: '3 heavy + 3 jumps',
    loadNote: '82% Trap Bar → Immediate Max Jump',
    cue: 'Verkhoshansky contrast theory: heavy neural drive immediately followed by explosive horizontal power.',
  },
  {
    id: 'lib-ru-kb-swing',
    name: 'Russian Hardstyle Kettlebell Swing',
    focusTag: 'Russian Theory',
    category: 'quickness',
    methodology: 'Russian',
    sets: 4,
    reps: '12',
    loadNote: 'Heavy KB · Crisp Hip Snap',
    cue: 'Hike deep into hips, snap glutes violently, lock ribs down at chest height—pure posterior-chain whip.',
  },
  {
    id: 'lib-ru-depth-drop',
    name: 'Russian Shock-Method Depth Drop to Stick/Rebound',
    focusTag: 'Russian Theory',
    category: 'quickness',
    methodology: 'Russian',
    sets: 3,
    reps: '4',
    loadNote: '18–24" Box · Full 2 min rest',
    cue: 'Step off smoothly, absorb fast with stiff ankles and hips, or explode immediately upward on contact.',
  },
  {
    id: 'lib-ru-iso-pull',
    name: 'Overcoming Isometric Mid-Thigh Pull',
    focusTag: 'Russian Theory',
    category: 'strength',
    methodology: 'Russian',
    sets: 4,
    reps: '4 sec max drive',
    loadNote: 'Pinned Barbell · 100% Intent',
    cue: 'Drive legs through the floor at max force against immovable pins—massive CNS strength with zero soreness.',
  },

  // American Compound Strength
  {
    id: 'lib-us-squat',
    name: 'Barbell Back Squat',
    focusTag: 'American Strength',
    category: 'strength',
    methodology: 'American',
    sets: 4,
    reps: '5',
    loadNote: '75–82% 1RM',
    cue: 'Brace 360° around the core, control depth cleanly, accelerate bar speed out of the hole.',
  },
  {
    id: 'lib-us-deadlift',
    name: 'Trap Bar / Barbell Deadlift',
    focusTag: 'American Strength',
    category: 'strength',
    methodology: 'American',
    sets: 4,
    reps: '4',
    loadNote: '78–85% 1RM',
    cue: 'Wedge hips tight, pull slack out of the bar, drive the floor away explosively.',
  },
  {
    id: 'lib-us-bench',
    name: 'Barbell / Neutral-Grip DB Bench Press',
    focusTag: 'American Strength',
    category: 'strength',
    methodology: 'American',
    sets: 4,
    reps: '6',
    loadNote: '75–80% 1RM · Shoulder-Safe Tuck',
    cue: 'Pin shoulder blades into bench, 45° elbow angle, explosive drive off the chest.',
  },
  {
    id: 'lib-us-rfess',
    name: 'Rear-Foot Elevated Split Squat',
    focusTag: 'American Strength',
    category: 'strength',
    methodology: 'American',
    sets: 3,
    reps: '6 / leg',
    loadNote: 'Moderate-Heavy DBs',
    cue: 'Builds unilateral front-leg block strength and hip stability without knee cave.',
  },
  {
    id: 'lib-us-pullups',
    name: 'Weighted / Strict Pull-Ups',
    focusTag: 'American Strength',
    category: 'strength',
    methodology: 'American',
    sets: 3,
    reps: '6–8',
    loadNote: 'Bodyweight or +15–25 lbs',
    cue: 'Full hang to chest-to-bar; drive elbows down toward back pockets for lat power.',
  },
  {
    id: 'lib-us-rdl',
    name: 'Barbell / DB Romanian Deadlift (RDL)',
    focusTag: 'American Strength',
    category: 'strength',
    methodology: 'American',
    sets: 3,
    reps: '8',
    loadNote: '3s Eccentric',
    cue: 'Hinge hips back cleanly to load hamstrings and glutes like your rear-hip swing load.',
  },

  // Arm Care & Catching
  {
    id: 'lib-jbands',
    name: 'External Rotation J-Band Series (90/90 & Side)',
    focusTag: 'Arm Care & Catching',
    category: 'arm_care',
    methodology: 'American',
    sets: 2,
    reps: '15 / move',
    loadNote: 'Light-Medium Band',
    cue: 'Slow controlled tempo; zero shrugging—wake up posterior rotator cuff.',
  },
  {
    id: 'lib-mb-scoop',
    name: 'Rotational Med-Ball Scoop Toss',
    focusTag: 'Arm Care & Catching',
    category: 'quickness',
    methodology: 'American',
    sets: 4,
    reps: '6 / side',
    loadNote: '6–8 lb Med Ball',
    cue: 'Fire hips ahead of chest; keep lead leg firm into the front-side block.',
  },
  {
    id: 'lib-crouch-replace',
    name: 'Low-Stance Catcher Foot-Replace & Stay-Down',
    focusTag: 'Arm Care & Catching',
    category: 'quickness',
    methodology: 'American',
    sets: 4,
    reps: '6 reps',
    loadNote: 'Max exchange speed',
    cue: 'Replace right foot cleanly without popping hips tall.',
  },
  {
    id: 'lib-10yd-sprint',
    name: '10-Yard First-Step Acceleration Starts',
    focusTag: 'Arm Care & Catching',
    category: 'quickness',
    methodology: 'American',
    sets: 5,
    reps: '10 yds',
    loadNote: 'Full 90s rest',
    cue: 'Low shin angle, violent arm punch, push the turf backward.',
  },
];

/**
 * Builds the coach's custom 7-day Monday–Sunday Weekly Calendar Schedule blending:
 * - American compound lifting (Mon)
 * - Russian explosive / contrast theory (Tue)
 * - Wednesday Eye & Reflex Training (colored wall balls + ping-pong balls)
 * - Japanese movement rhythm & Turkish armor (Thu)
 * - Friday Walk Through Nature (unplugged active recovery)
 * - Saturday Game-Speed Integration & Arm Care
 * - Sunday Rest, Mobility & Visualization
 */
export function buildDefaultSevenDaySchedule(todayKey?: string): WorkoutDay[] {
  const doneStamp = todayKey ? [todayKey] : [];
  return [
    {
      id: 'wk-mon',
      weekday: 'mon',
      dayLabel: 'Monday',
      focus: 'American Compound Strength & Power',
      theme: 'strength',
      coachNote: 'Build raw base force with crisp bar speed on Squat, Deadlift & Bench.',
      exercises: [
        {
          id: 'ex-mon-1',
          name: 'Barbell Back Squat',
          category: 'strength',
          methodology: 'American',
          sets: 4,
          reps: '5',
          loadNote: '75–80% 1RM',
          cue: 'Brace core tight, control depth, explode up through full foot.',
          completedDates: doneStamp,
        },
        {
          id: 'ex-mon-2',
          name: 'Trap Bar / Barbell Deadlift',
          category: 'strength',
          methodology: 'American',
          sets: 4,
          reps: '4',
          loadNote: '78–82% 1RM',
          cue: 'Drive the floor away hard; crisp hip lock at top.',
          completedDates: doneStamp,
        },
        {
          id: 'ex-mon-3',
          name: 'Barbell / Neutral-Grip DB Bench Press',
          category: 'strength',
          methodology: 'American',
          sets: 4,
          reps: '6',
          loadNote: 'RPE 8',
          cue: '45° elbow tuck to protect shoulders; explosive drive.',
          completedDates: [],
        },
        {
          id: 'ex-mon-4',
          name: 'Weighted / Strict Pull-Ups',
          category: 'strength',
          methodology: 'American',
          sets: 3,
          reps: '6–8',
          loadNote: 'Bodyweight or +15 lbs',
          cue: 'Drive elbows toward back pockets for upper-back armor.',
          completedDates: [],
        },
      ],
    },
    {
      id: 'wk-tue',
      weekday: 'tue',
      dayLabel: 'Tuesday',
      focus: 'Russian Explosive & Contrast Theory',
      theme: 'explosive',
      coachNote: 'High-intent neural drive, crisp rest periods—every single rep is explosive.',
      exercises: [
        {
          id: 'ex-tue-1',
          name: 'Russian Contrast Complex (Heavy Pull → Broad Jump)',
          category: 'quickness',
          methodology: 'Russian',
          sets: 4,
          reps: '3 heavy + 3 jumps',
          loadNote: '80% Trap Bar → Max Jump',
          cue: 'Heavy neural activation straight into explosive horizontal leap.',
          completedDates: doneStamp,
        },
        {
          id: 'ex-tue-2',
          name: 'Russian Hardstyle Kettlebell Swing',
          category: 'quickness',
          methodology: 'Russian',
          sets: 4,
          reps: '12',
          loadNote: 'Heavy KB',
          cue: 'Violent hip snap + ribcage brace—pure posterior-chain speed.',
          completedDates: [],
        },
        {
          id: 'ex-tue-3',
          name: 'Rotational Med-Ball Scoop Toss',
          category: 'quickness',
          methodology: 'Russian',
          sets: 4,
          reps: '6 / side',
          loadNote: '6–8 lb Med Ball',
          cue: 'Hips lead shoulders into a firm front-leg block.',
          completedDates: [],
        },
      ],
    },
    {
      id: 'wk-wed',
      weekday: 'wed',
      dayLabel: 'Wednesday',
      focus: 'Eye & Reflex Training (Vision Speed)',
      theme: 'vision_reflex',
      coachNote: 'Train the eyes and hands like a weapon: colored wall balls, ping-pong rebounds & quick reads.',
      exercises: [
        {
          id: 'ex-wed-1',
          name: 'Colored Ball Wall-Reaction Toss & Call',
          category: 'vision_reflex',
          methodology: 'Vision/Reflex',
          sets: 4,
          reps: '90 sec',
          loadNote: 'Multicolor Wall Balls',
          cue: 'Throw sharply off the wall, call out the color before snatching cleanly with alternating hands.',
          completedDates: [],
        },
        {
          id: 'ex-wed-2',
          name: 'Small Ping-Pong Ball Wall Rebound Tracking',
          category: 'vision_reflex',
          methodology: 'Vision/Reflex',
          sets: 4,
          reps: '60 sec',
          loadNote: 'Small Ping-Pong Balls · 6–8 ft',
          cue: 'Keep head quiet and eyes glued to the tiny ping-pong ball off fast wall ricochets.',
          completedDates: [],
        },
        {
          id: 'ex-wed-3',
          name: 'Numbered / Dot-Marked Ball Spin Recognition',
          category: 'vision_reflex',
          methodology: 'Vision/Reflex',
          sets: 3,
          reps: '15 reps',
          loadNote: 'Marked Balls',
          cue: 'Call the number or dot color out loud before the ball hits your glove/hand.',
          completedDates: [],
        },
      ],
    },
    {
      id: 'wk-thu',
      weekday: 'thu',
      dayLabel: 'Thursday',
      focus: 'Japanese Rhythm & Turkish Rotational Armor',
      theme: 'global_flow',
      coachNote: 'Fluid ground connection (Japanese) paired with deep overhead shoulder & core armor (Turkish).',
      exercises: [
        {
          id: 'ex-thu-1',
          name: 'Japanese Shiko Sumo Hip-Split & Ground Transfer',
          category: 'mobility',
          methodology: 'Japanese',
          sets: 3,
          reps: '10 / side',
          loadNote: 'Barefoot · Slow Control',
          cue: 'Sink deep into hips, balance smoothly on one leg, plant into the ground with total poise.',
          completedDates: [],
        },
        {
          id: 'ex-thu-2',
          name: 'Turkish Get-Up (Full-Body & Shoulder Armor)',
          category: 'strength',
          methodology: 'Turkish',
          sets: 3,
          reps: '3 / side',
          loadNote: 'Moderate KB / DB',
          cue: 'Lock eyes on the bell, pack shoulder blade down, own every transition.',
          completedDates: [],
        },
        {
          id: 'ex-thu-3',
          name: 'Heavy Club / Steel Mace 360° Shield Cast',
          category: 'arm_care',
          methodology: 'Turkish',
          sets: 3,
          reps: '10 / direction',
          loadNote: '10–15 lb Club/Mace',
          cue: 'Pull lats down, cast smoothly behind spine—unmatched forearm & shoulder durability.',
          completedDates: [],
        },
        {
          id: 'ex-thu-4',
          name: 'High-Rep Precision Towel Tempo & Kinetic Rhythm',
          category: 'quickness',
          methodology: 'Japanese',
          sets: 3,
          reps: '20 reps',
          loadNote: 'Towel · Zero Tension',
          cue: 'Loose hands, connected hips—hear the whip snap right out front.',
          completedDates: [],
        },
      ],
    },
    {
      id: 'wk-fri',
      weekday: 'fri',
      dayLabel: 'Friday',
      focus: 'Walk Through Nature & Nervous System Reset',
      theme: 'nature',
      coachNote: 'Step away from screens and cages. Walk through trees/trails, breathe through the nose, and reset the mind.',
      exercises: [
        {
          id: 'ex-fri-1',
          name: 'Walk Through Nature (Unplugged Trail Reset)',
          category: 'nature_recovery',
          methodology: 'Nature/Recovery',
          sets: 1,
          reps: '35–45 min',
          loadNote: 'Outdoors · Phone Away',
          cue: 'Walk an outdoor trail or park, breathe slowly through your nose, let your mind and body recharge.',
          completedDates: [],
        },
        {
          id: 'ex-fri-2',
          name: 'Barefoot Grass Walk & Foot-Tripod Feel',
          category: 'nature_recovery',
          methodology: 'Nature/Recovery',
          sets: 1,
          reps: '10 min',
          loadNote: 'Natural Grass · Barefoot',
          cue: 'Reconnect arches and toes to the ground for cleaner balance and ground force.',
          completedDates: [],
        },
      ],
    },
    {
      id: 'wk-sat',
      weekday: 'sat',
      dayLabel: 'Saturday',
      focus: 'Game-Speed Integration & Arm Care',
      theme: 'game_speed',
      coachNote: 'Sharp speed, crisp arm care, and game-ready energy without burning the legs out.',
      exercises: [
        {
          id: 'ex-sat-1',
          name: '10-Yard First-Step Acceleration Starts',
          category: 'quickness',
          methodology: 'American',
          sets: 5,
          reps: '10 yds',
          loadNote: 'Full 90s rest',
          cue: 'Low shin angle, explosive first three steps.',
          completedDates: [],
        },
        {
          id: 'ex-sat-2',
          name: 'External Rotation J-Band Series (90/90 & Side)',
          category: 'arm_care',
          methodology: 'American',
          sets: 2,
          reps: '15 / move',
          loadNote: 'Light-Medium Band',
          cue: 'Clean posterior-cuff activation with zero shrugging.',
          completedDates: [],
        },
      ],
    },
    {
      id: 'wk-sun',
      weekday: 'sun',
      dayLabel: 'Sunday',
      focus: 'Rest, Mobility Flow & Mental Visualization',
      theme: 'recovery',
      coachNote: 'Full recovery day: light hip/thoracic mobility, hydration, and 5 minutes visualizing clean at-bats/pitches.',
      exercises: [
        {
          id: 'ex-sun-1',
          name: 'Decompression Walk + 4-4-4-4 Box Breathing',
          category: 'nature_recovery',
          methodology: 'Nature/Recovery',
          sets: 1,
          reps: '20 min',
          loadNote: 'Easy Pace · Calm Focus',
          cue: 'Prepares sleep quality and mental clarity for Monday.',
          completedDates: [],
        },
      ],
    },
  ];
}

export const WORKOUT_TEMPLATES: WorkoutTemplatePreset[] = [
  {
    id: 'tpl-global-hybrid',
    title: 'Coach Hybrid 7-Day Global Schedule',
    subtitle: 'Mon American · Tue Russian · Wed Eye & Reflex · Thu Japanese/Turkish · Fri Nature Walk · Sat Speed · Sun Rest',
    days: buildDefaultSevenDaySchedule().map(({ id: _id, ...rest }) => rest),
  },
  {
    id: 'tpl-pitcher-global',
    title: 'Pitcher 7-Day Hybrid Arm & Reflex Week',
    subtitle: 'American strength, Turkish shoulder armor, Wed wall-ball vision, Fri nature walk & arm care',
    days: buildDefaultSevenDaySchedule().map(({ id: _id, ...rest }) =>
      rest.weekday === 'sat'
        ? {
            ...rest,
            focus: 'Bullpen / Mound Prep & Cuff Armor',
            exercises: [
              {
                id: 'tpl-pg-1',
                name: 'External Rotation J-Band Series (90/90 & Side)',
                category: 'arm_care',
                methodology: 'American',
                sets: 2,
                reps: '15 / move',
                loadNote: 'Band',
                cue: 'Wake up posterior cuff cleanly before throwing.',
                completedDates: [],
              },
              {
                id: 'tpl-pg-2',
                name: 'Half-Kneeling Bottoms-Up Kettlebell Press',
                category: 'arm_care',
                methodology: 'Turkish',
                sets: 3,
                reps: '6 / side',
                loadNote: 'Light KB',
                cue: 'Reflexive rotator cuff stability.',
                completedDates: [],
              },
            ],
          }
        : rest
    ),
  },
  {
    id: 'tpl-catcher-global',
    title: 'Catcher 7-Day Pop-Time, Reflex & Mobility Week',
    subtitle: 'Japanese hip depth, Wed colored wall-ball/ping-pong tracking, Fri nature walk & crouch power',
    days: buildDefaultSevenDaySchedule().map(({ id: _id, ...rest }) =>
      rest.weekday === 'sat'
        ? {
            ...rest,
            focus: 'Catcher Pop-Time & Foot-Replace Speed',
            exercises: [
              {
                id: 'tpl-cg-1',
                name: 'Low-Stance Catcher Foot-Replace & Stay-Down',
                category: 'quickness',
                methodology: 'American',
                sets: 4,
                reps: '6 reps',
                loadNote: 'Max exchange speed',
                cue: 'Stay low—drive forward instead of popping up.',
                completedDates: [],
              },
              {
                id: 'tpl-cg-2',
                name: 'Japanese Shiko Sumo Hip-Split & Ground Transfer',
                category: 'mobility',
                methodology: 'Japanese',
                sets: 2,
                reps: '8 / side',
                loadNote: 'Barefoot',
                cue: 'Keep receiving hips fresh and deep.',
                completedDates: [],
              },
            ],
          }
        : rest
    ),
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
    methodology: item.methodology,
    sets: item.sets,
    reps: item.reps,
    loadNote: item.loadNote,
    cue: item.cue,
    completedDates: [],
  };
}
