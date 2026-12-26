import type { WorkoutExercise } from '../types/domain';

export interface WorkoutPictographInfo {
  id: string;
  imageUrl: string;
  alt: string;
  phases: [string, string, string];
}

const base = () => import.meta.env.BASE_URL || './';

const PICTOGRAPH_MAP: Record<string, { file: string; alt: string; phases: [string, string, string] }> = {
  squat: {
    file: 'back-squat.jpg',
    alt: '3-frame realistic Barbell Back Squat sequence',
    phases: ['1. Setup', '2. Parallel', '3. Drive Up'],
  },
  deadlift: {
    file: 'deadlift.jpg',
    alt: '3-frame realistic Deadlift hinge and lockout sequence',
    phases: ['1. Hinge', '2. Floor Drive', '3. Lockout'],
  },
  bench: {
    file: 'bench-press.jpg',
    alt: '3-frame realistic Bench Press sequence',
    phases: ['1. Lock Set', '2. 45° Lower', '3. Press'],
  },
  pullup: {
    file: 'pullup-row.jpg',
    alt: '3-frame realistic Pull-Up and upper-back pull sequence',
    phases: ['1. Dead Hang', '2. Elbow Drive', '3. Bar Pull'],
  },
  russian_kb: {
    file: 'russian-explosive.jpg',
    alt: '3-frame realistic Russian Kettlebell Swing explosive hip snap sequence',
    phases: ['1. Deep Hike', '2. Hip Snap', '3. Lockout'],
  },
  vision_wall: {
    file: 'vision-wall-ball.jpg',
    alt: '3-frame realistic Eye and Reflex Wall-Ball tracking sequence',
    phases: ['1. Throw', '2. Eye Lock', '3. Quick Catch'],
  },
  japanese_shiko: {
    file: 'japanese-shiko.jpg',
    alt: '3-frame realistic Japanese Shiko hip-split ground balance sequence',
    phases: ['1. Deep Split', '2. Single-Leg', '3. Ground Plant'],
  },
  turkish_getup: {
    file: 'turkish-getup.jpg',
    alt: '3-frame realistic Turkish Get-Up overhead armor sequence',
    phases: ['1. Floor Lock', '2. Half-Kneel', '3. Tall Stand'],
  },
  nature_walk: {
    file: 'nature-walk.jpg',
    alt: '3-frame realistic Walk Through Nature recovery sequence',
    phases: ['1. Step Out', '2. Trail Breath', '3. Reset'],
  },
  arm_care: {
    file: 'arm-care-speed.jpg',
    alt: '3-frame realistic Arm Care J-Band and rotational sequence',
    phases: ['1. 90/90 Set', '2. Cuff Rotate', '3. Full Whip'],
  },
};

/**
 * Matches any workout exercise (built-in or coach-typed custom drill) to its realistic
 * 3-frame sports-science sequence pictograph.
 */
export function resolveWorkoutPictograph(
  exercise: Pick<WorkoutExercise, 'name' | 'category' | 'methodology'>
): WorkoutPictographInfo {
  const n = exercise.name.toLowerCase();

  let key: keyof typeof PICTOGRAPH_MAP = 'squat';

  if (
    n.includes('wall') ||
    n.includes('ping-pong') ||
    n.includes('ping pong') ||
    n.includes('colored') ||
    n.includes('spin') ||
    n.includes('peripheral') ||
    n.includes('eye') ||
    n.includes('reflex') ||
    exercise.category === 'vision_reflex'
  ) {
    key = 'vision_wall';
  } else if (
    n.includes('nature') ||
    n.includes('walk') ||
    n.includes('breath') ||
    n.includes('grass') ||
    n.includes('trail') ||
    exercise.category === 'nature_recovery'
  ) {
    key = 'nature_walk';
  } else if (
    n.includes('turkish') ||
    n.includes('get-up') ||
    n.includes('get up') ||
    n.includes('windmill') ||
    n.includes('bottoms-up') ||
    n.includes('mace') ||
    n.includes('club')
  ) {
    key = 'turkish_getup';
  } else if (
    n.includes('shiko') ||
    n.includes('japanese') ||
    n.includes('barefoot') ||
    n.includes('90/90 hip') ||
    n.includes('mobility')
  ) {
    key = 'japanese_shiko';
  } else if (
    n.includes('kettlebell') ||
    n.includes('swing') ||
    n.includes('contrast') ||
    n.includes('depth') ||
    n.includes('jump') ||
    n.includes('bound') ||
    n.includes('russian')
  ) {
    key = 'russian_kb';
  } else if (
    n.includes('deadlift') ||
    n.includes('rdl') ||
    n.includes('hinge') ||
    n.includes('mid-thigh') ||
    n.includes('carry') ||
    n.includes('carries')
  ) {
    key = 'deadlift';
  } else if (
    n.includes('bench') ||
    n.includes('press') ||
    n.includes('push')
  ) {
    key = 'bench';
  } else if (
    n.includes('pull-up') ||
    n.includes('pullup') ||
    n.includes('row') ||
    n.includes('chin')
  ) {
    key = 'pullup';
  } else if (
    n.includes('squat') ||
    n.includes('lunge') ||
    n.includes('crouch')
  ) {
    key = 'squat';
  } else if (
    n.includes('j-band') ||
    n.includes('band') ||
    n.includes('plyo') ||
    n.includes('med-ball') ||
    n.includes('towel') ||
    n.includes('throw') ||
    n.includes('sprint') ||
    n.includes('scap') ||
    exercise.category === 'arm_care'
  ) {
    key = 'arm_care';
  } else if (exercise.methodology === 'Turkish') {
    key = 'turkish_getup';
  } else if (exercise.methodology === 'Japanese') {
    key = 'japanese_shiko';
  } else if (exercise.methodology === 'Russian') {
    key = 'russian_kb';
  }

  const info = PICTOGRAPH_MAP[key];
  return {
    id: key,
    imageUrl: `${base()}workouts/${info.file}`,
    alt: info.alt,
    phases: info.phases,
  };
}
