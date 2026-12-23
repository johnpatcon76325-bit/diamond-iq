# DiamondIQ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build DiamondIQ, an installable multi-coach baseball analytics PWA with S-Pen video telestration, real-time glowing holographic Deep Analysis for Hitting/Pitching/Catching, Pro Compare, coach-provisioned student logins, automated Progress milestone pie charts, Workouts/Nutrition/Updates tabs, and Firebase Blaze cloud sync (Cloud Functions, FCM lock-screen morning quotes, and Stripe coach billing).

**Architecture:** Client-side React 19 + TypeScript + Vite PWA backed by a clean `DataService` interface with two interchangeable adapters: `LocalDemoService` (IndexedDB + localStorage, pre-seeded for instant zero-config testing) and `FirebaseService` (Firebase Auth with custom claims, Firestore real-time `onSnapshot`, Cloud Storage, and Firebase Cloud Functions v2 for student provisioning, hourly FCM lock-screen morning quotes, and Stripe subscriptions). Pose extraction runs on-device via `@mediapipe/tasks-vision`, feeding a modular 3-mode biomechanics strategy engine (`hitting | pitching | catching`) and a Three.js Fresnel X-Ray holographic renderer (with Canvas2D fallback).

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, `@mediapipe/tasks-vision`, Lucide React, Vitest + React Testing Library, Firebase Web SDK v11, Firebase Cloud Functions v2 (`firebase-functions`, `firebase-admin`, `stripe`).

**Spec:** `C:\Users\johnp\.gemini\antigravity\scratch\diamond-iq\docs\superpowers\specs\2026-12-22-baseball-analytics-coach-design.md`

---

## Global Constraints

- **Target workspace:** `C:\Users\johnp\.gemini\antigravity\scratch\diamond-iq` (Node.js LTS required; install via `winget install OpenJS.NodeJS.LTS` if `node` is not on PATH).
- **Mechanic modes (v1):** Exactly `'hitting' | 'pitching' | 'catching'` using a modular strategy registry extensible to future position throws.
- **4-tier power-loss scale:** `green` (`85–100`), `yellow` (`65–84`), `orange` (`45–64`), `red` (`0–44`).
- **Fixed bottom control dock (Video & Deep Analysis):** Bold, touch/S-Pen-ready buttons for Rewind, Play/Pause, Slow-Mo (`1x`, `0.5x`, `0.25x`, `0.1x`), Frame Scrub Slider with phase markers, S-Pen Draw/Markup Toggle (with Palm Rejection Lock), and Voiceover Breakdown Record/Replay.
- **Deep Analysis aesthetic:** Dark obsidian HUD (`#050914`), glowing translucent cyan/blue (`#00E5FF` / `#38BDF8`) 3D anatomical hologram driven by the student's actual pose frames, internal glowing kinetic pathways, Green/Yellow/Orange/Red joint power-loss halos, and flanking telemetry panels.
- **Student auth boundary:** No public student self-registration; coaches provision each student's email login and password and receive a one-tap Copy Credentials Card.
- **Multi-coach paid access:** Multi-tenant `coaches/{coachId}/...` schema with Stripe subscription gating and `FOUNDER_COACH_EMAILS` permanent bypass.
- **Morning motivational quote:** Lock-screen FCM Web Push scheduled via Cloud Functions + visible Morning Quote Banner inside the app, backed by a 60+ baseball quote auto-rotation bank.
- **Cross-device media:** Voiceover audio client-encoded to universal WAV (16kHz mono PCM) or MP4/AAC (never Chrome-only `.webm/opus`); live capture prefers `video/mp4;codecs=avc1`; single-rep analysis trim window clamped to `<= 10` seconds.
- **Firestore rules authoring:** `firestore.rules` MUST be authored by invoking the `firestore-rules-author` specialist subagent.

---

## Review Focus

1. **Samsung Chrome ↔ iPhone Safari voiceover playback failure:** Chrome `MediaRecorder` defaults to `.webm/opus` which fails on iOS Safari; universal WAV encoding must produce a valid RIFF/WAVE 16kHz mono PCM blob playable everywhere (pinned in Task 4: `audioEncoder.test.ts`).
2. **Catching mechanics penalized by pitching leg-lift rubric:** A catcher's crouched stance and rapid throw-down transfer has no mound leg-lift; `'catching'` mode must score a compact low-base exchange cleanly without false Red flags (pinned in Task 2: `biomechanics.test.ts`).
3. **Inverted metric direction for Pop-Time in Progress tab:** A lower `popTimeSec` (e.g., `2.15s -> 1.96s`) is a positive gain and must show an improvement delta and unlock quickness thresholds (pinned in Task 3: `milestoneEngine.test.ts`).
4. **Occluded pose landmarks & long multi-rep cage clips:** Missing ankles/wrists must never emit `NaN` weight-load percentages, and a 45s uploaded clip must clamp its analysis trim window to `<= 10s` (pinned in Task 2: `biomechanics.test.ts` and Task 4: `audioEncoder.test.ts`).
5. **Multi-tenant isolation & closed student signup:** Uninvited students cannot self-register, coaches cannot read another coach's roster, and unsubscribed non-founder coaches are blocked from provisioning students (pinned in Task 1: `localDemoService.test.ts` and Task 7: `functions.test.ts`).

---

## File Structure

```text
diamond-iq/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── firebase.json
├── firestore.rules                       # Authored via firestore-rules-author subagent
├── storage.rules
├── public/
│   ├── manifest.webmanifest
│   └── firebase-messaging-sw.js          # FCM lock-screen push receiver
├── docs/
│   └── FIREBASE_SETUP.md
├── src/
│   ├── main.tsx
│   ├── index.css                         # Tailwind v4 + obsidian HUD variables
│   ├── App.tsx                           # Root auth, Coach Dashboard & Student Tab Workspace
│   ├── types/domain.ts                   # All shared multi-tenant & biomechanics types
│   ├── data/
│   │   ├── quoteBank.ts                  # 60+ baseball motivational quotes + date resolver
│   │   └── sampleData.ts                 # Pre-seeded coach, 3 students, 3D pose sequences
│   ├── services/
│   │   ├── dataService.ts                # DataService interface + runtime factory
│   │   ├── localDemoService.ts           # IndexedDB + localStorage adapter (zero-config)
│   │   ├── firebaseClient.ts             # Lazy Firebase app/auth/db/storage/messaging init
│   │   ├── firebaseService.ts            # Production Firebase Blaze DataService adapter
│   │   └── __tests__/localDemoService.test.ts
│   ├── biomechanics/
│   │   ├── scoring.ts                    # PowerTier mapping, CoM weight load, One-Euro filter
│   │   ├── evaluators.ts                 # Hitting, Pitching & Catching 4-phase strategy registry
│   │   ├── poseExtractor.ts              # MediaPipe PoseLandmarker browser extractor
│   │   ├── proModels.ts                  # Parametric 3D Pro Reference poses & benchmarks (R/L)
│   │   └── __tests__/biomechanics.test.ts
│   ├── progress/
│   │   ├── milestoneEngine.ts            # Baseline deltas + auto-updating pie thresholds
│   │   └── __tests__/milestoneEngine.test.ts
│   ├── media/
│   │   ├── audioEncoder.ts               # 16kHz PCM WAV encoder, codec picker, 10s trim clamp
│   │   └── __tests__/audioEncoder.test.ts
│   └── components/
│       ├── auth/AuthScreen.tsx           # Closed sign-in + Coach paid signup modal
│       ├── coach/CoachDashboard.tsx      # Roster, +Add Student login modal, Quote Manager
│       ├── layout/MorningQuoteBanner.tsx # Daily morning quote + push opt-in / iOS guide
│       ├── video/
│       │   ├── BottomControlDock.tsx     # Shared Video + Deep Analysis bottom bar
│       │   ├── SPenCanvas.tsx            # Palm-rejected S-Pen Pointer Events telestration
│       │   └── VideoStudioTab.tsx        # Live capture, import, trim, voiceover breakdown
│       ├── hologram/
│       │   ├── hologramUtils.ts          # Landmark retargeting, Fresnel colors, WebGL check
│       │   ├── HologramScene.tsx         # Three.js glowing blue 3D hologram + Canvas2D fallback
│       │   ├── DeepAnalysisTab.tsx       # Hologram stage + flanking weight/power HUD panels
│       │   └── __tests__/hologramUtils.test.ts
│       ├── pro/ProCompareTab.tsx         # Synced side-by-side + Ghost Overlay + Diff cards
│       ├── progress/ProgressTab.tsx      # Baselines, Trend Graph, Next-Goal Pie Chart
│       ├── tabs/
│       │   ├── WorkoutsTab.tsx           # Weight lifting plan + live check-offs
│       │   ├── NutritionTab.tsx          # Fueling targets, meal blocks + check-offs
│       │   ├── UpdatesTab.tsx            # Real-time coaching feed + replies
│       │   └── ProfileTab.tsx            # Student bio, PRs, push toggle, password change
│       └── __tests__/workflowIntegration.test.tsx
└── functions/
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── index.ts                      # provisionStudentAccount, sendDailyMotivationalQuotes, Stripe
        ├── logic.ts                      # Pure testable helpers (timezone hour, quote pick, gating)
        └── __tests__/functions.test.ts
```

---

## Tasks

### Task 1: Project Scaffold, Domain Types & Multi-Tenant Data Layer

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`, `src/main.tsx`
- Create: `public/manifest.webmanifest`, `public/firebase-messaging-sw.js`
- Create: `src/types/domain.ts`
- Create: `src/data/quoteBank.ts`, `src/data/sampleData.ts`
- Create: `src/services/dataService.ts`, `src/services/localDemoService.ts`, `src/services/firebaseClient.ts`, `src/services/firebaseService.ts`
- Test: `src/services/__tests__/localDemoService.test.ts`

**Interfaces:**
- Consumes: None (foundation task).
- Produces:
  - All shared types in `src/types/domain.ts`: `MechanicMode`, `PowerTier`, `CameraAngle`, `Handedness`, `CoachProfile`, `StudentProfile`, `VideoClip`, `PoseFrame`, `Landmark3D`, `BiomechanicsReport`, `JointDiagnostic`, `MarkupStroke`, `VoiceoverBreakdown`, `BreakdownEvent`, `WorkoutPlan`, `NutritionPlan`, `ProgressPlan`, `MilestoneThreshold`, `CoachUpdate`, `DailyQuote`, `ProReference`, `AuthSession`, `ProvisionedCredentials`.
  - `getMorningQuoteForDate(dateKey: string, customQuotes: Record<string, DailyQuote>): DailyQuote` in `src/data/quoteBank.ts`.
  - `DataService` interface and `getDataService(): DataService` in `src/services/dataService.ts` with methods: `getSession`, `signIn(email, password)`, `signOut`, `registerCoach(input)`, `switchDemoRole(role, studentId?)`, `getCoachProfile`, `updateCoachProfile`, `listStudents`, `provisionStudent(input): Promise<{ student: StudentProfile; credentials: ProvisionedCredentials }>`, `updateStudentProfile`, `updateStudentPassword`, `listVideos(studentId)`, `saveVideo(studentId, video, mediaBlob?)`, `getMediaUrl(keyOrUrl)`, `getWorkoutPlan`, `saveWorkoutPlan`, `getNutritionPlan`, `saveNutritionPlan`, `getProgressPlan`, `saveProgressPlan`, `listUpdates`, `postUpdate`, `listProReferences`, `saveProReference`, `getDailyQuotes`, `saveDailyQuote`, `saveFcmToken`, `createCheckoutSession`, `subscribeStudentData(studentId, onChange)`.

- [ ] **Step 1: Verify Node.js LTS & scaffold project workspace**
  - Check `node --version`; if missing on this Windows host, install Node.js LTS (`winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements`), initialize `package.json` inside `C:\Users\johnp\.gemini\antigravity\scratch\diamond-iq`, and install runtime + dev dependencies (`react`, `react-dom`, `three`, `@types/three`, `@mediapipe/tasks-vision`, `lucide-react`, `firebase`, `tailwindcss`, `@tailwindcss/vite`, `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `fake-indexeddb`).
  - Configure `vite.config.ts` with React, Tailwind v4, and Vitest (`environment: 'jsdom'`), plus PWA `public/manifest.webmanifest` and `public/firebase-messaging-sw.js`.

- [ ] **Step 2: Write domain types (`src/types/domain.ts`) and quote bank (`src/data/quoteBank.ts`)**
  - Define every interface listed in `Produces` with strict TypeScript types matching Section 5.5–5.6 of the spec.
  - Populate `QUOTE_BANK` with 60+ distinct baseball & athletic mindset quotes and implement `getMorningQuoteForDate(dateKey, customQuotes)` so a coach's custom quote for `YYYY-MM-DD` overrides the deterministic daily rotation.

- [ ] **Step 3: Write failing tests in `src/services/__tests__/localDemoService.test.ts`**
  - Test `rejects_unknown_student_login`: calling `signIn('stranger@example.com', 'pass')` throws an unauthorized error (verifying closed student access).
  - Test `provisions_student_credentials_and_logs_in`: authenticated active coach calls `provisionStudent({ name, email, password, position, bats, throws })`, receives `{ student, credentials }`, signs out, and signs in successfully as that student using the exact provisioned email + password.
  - Test `isolates_multi_coach_rosters`: registering a second paid coach creates an empty separate roster that cannot read or mutate Coach 1's students.
  - Test `blocks_unsubscribed_coach_from_provisioning`: a non-founder coach with `subscriptionStatus: 'past_due'` is rejected when calling `provisionStudent`.
  - Test `resolves_custom_vs_bank_morning_quote`: `getMorningQuoteForDate` returns bank quote by default and switches immediately when coach saves a custom quote for that date.

- [ ] **Step 4: Run tests to verify failure**
  - Run: `npx vitest run src/services/__tests__/localDemoService.test.ts`
  - Expected: FAIL (`localDemoService` not implemented).

- [ ] **Step 5: Implement `sampleData.ts`, `dataService.ts`, `localDemoService.ts`, `firebaseClient.ts`, and `firebaseService.ts`**
  - `sampleData.ts`: Pre-seed 1 Founder Coach (`coach@diamondiq.app` / `coach123`), 3 students (Hitter `Marcus Rivera`, Pitcher `Caleb Vance`, Catcher `Devon Cruz`) with demo logins, baseline metrics, workouts, nutrition plans, progress milestones, updates, and realistic 30-frame 3D pose sequences for Hitting, Pitching, and Catching.
  - `localDemoService.ts`: Implement `DataService` using `localStorage` + IndexedDB for binary video/audio blobs, multi-coach isolation by `coachId`, and subscription gating.
  - `firebaseClient.ts` & `firebaseService.ts`: Implement the production Firebase Blaze adapter using `VITE_FIREBASE_*` env vars, Firestore real-time `onSnapshot`, Cloud Storage uploads, FCM token retrieval, and `httpsCallable` calls to `provisionStudentAccount`, `createCoachCheckoutSession`, and `createBillingPortalSession`. `getDataService()` returns `FirebaseService` when Firebase env vars are configured, else `LocalDemoService`.

- [ ] **Step 6: Run tests and TypeScript check to verify pass**
  - Run: `npx vitest run src/services/__tests__/localDemoService.test.ts` and `npx tsc --noEmit`
  - Expected: All 5+ tests PASS, 0 TypeScript errors.

---

### Task 2: Biomechanics Engine (Hitting, Pitching & Catching) + MediaPipe Pose Extractor

**Files:**
- Create: `src/biomechanics/scoring.ts`
- Create: `src/biomechanics/evaluators.ts`
- Create: `src/biomechanics/poseExtractor.ts`
- Create: `src/biomechanics/proModels.ts`
- Test: `src/biomechanics/__tests__/biomechanics.test.ts`

**Interfaces:**
- Consumes: `MechanicMode`, `PowerTier`, `CameraAngle`, `Handedness`, `PoseFrame`, `Landmark3D`, `BiomechanicsReport`, `JointDiagnostic`, `ProReference` from `src/types/domain.ts`.
- Produces:
  - `scoreToPowerTier(score: number): PowerTier` (`>=85` green, `>=65` yellow, `>=45` orange, else red) in `src/biomechanics/scoring.ts`.
  - `computeWeightLoad(landmarks: Landmark3D[], handedness: Handedness, cameraAngle: CameraAngle): { rearPct: number; frontPct: number; comX: number; confidence: 'high' | 'medium' | 'low' }` in `src/biomechanics/scoring.ts`.
  - `smoothPoseFrames(frames: PoseFrame[]): PoseFrame[]` in `src/biomechanics/scoring.ts`.
  - `evaluateMechanics(mode: MechanicMode, frames: PoseFrame[], handedness: Handedness, cameraAngle: CameraAngle): BiomechanicsReport` in `src/biomechanics/evaluators.ts`.
  - `extractPoseFromVideo(videoEl: HTMLVideoElement, trimStartSec: number, trimEndSec: number, onProgress?: (pct: number) => void): Promise<PoseFrame[]>` in `src/biomechanics/poseExtractor.ts`.
  - `BUILT_IN_PRO_MODELS: ProReference[]` and `getBuiltInProModel(mode: MechanicMode, handedness: Handedness): ProReference` in `src/biomechanics/proModels.ts`.

- [ ] **Step 1: Write failing tests in `src/biomechanics/__tests__/biomechanics.test.ts`**
  - Test `maps_scores_to_exact_four_power_tiers`: asserts `85 -> 'green'`, `84 -> 'yellow'`, `65 -> 'yellow'`, `64 -> 'orange'`, `45 -> 'orange'`, `44 -> 'red'`.
  - Test `computes_weight_load_for_right_and_left_handedness`: shifts synthetic CoM toward rear ankle and verifies `rearPct` is `65–80%` and `rearPct + frontPct === 100` for both `'R'` and `'L'`.
  - Test `handles_occluded_or_missing_landmarks_without_nan`: passes frames with missing/zero-visibility ankles and wrists; verifies `rearPct`, `frontPct`, and `overallScore` are finite numbers (no `NaN`) and `confidence` drops to `'low'`.
  - Test `evaluates_hitting_power_loss_when_front_knee_collapses`: compares an optimal hitting sequence (`overallScore >= 85`, `'green'`) against a lunging/collapsed-lead-knee sequence (drops to `'orange'` or `'red'` with a front-side block improvement callout).
  - Test `catching_mode_does_not_penalize_low_stance_quick_exchange`: passes a crouched catcher throw-down sequence (no mound leg lift) to `evaluateMechanics('catching', ...)` and verifies `overallScore >= 75` (`'green'` or `'yellow'`) with catcher-specific phase names (`Receiving Stance`, `Quick Exchange`, `Directional Stride`, `Block & Release`), whereas `'pitching'` expects mound gather/drive phases.
  - Test `provides_built_in_pro_models_for_all_modes_and_handedness`: verifies `getBuiltInProModel(mode, hand)` returns valid 3D pose frames and benchmarks for all 6 `(hitting|pitching|catching) x (R|L)` combinations.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run src/biomechanics/__tests__/biomechanics.test.ts`
  - Expected: FAIL (modules not defined).

- [ ] **Step 3: Implement `scoring.ts`, `evaluators.ts`, `proModels.ts`, and `poseExtractor.ts`**
  - `scoring.ts`: Anthropometric weighted CoM projection onto rear-to-lead ankle vector, handedness-aware rear/front split, camera-angle confidence tagging (`'high'` for `'side'`, `'medium'` for `'front'|'behind'`, `'low'` if visibility `< 0.5`), and One-Euro smoothing filter.
  - `evaluators.ts`: Strategy registry (`MECHANIC_EVALUATORS: Record<MechanicMode, EvaluatorFn>`) implementing the 4-phase checkpoints from Section 5.2 for `'hitting'`, `'pitching'`, and `'catching'`, returning per-frame `weightLoad`, per-joint `PowerTier` map (`rearHip`, `pelvisCore`, `frontKnee`, `shoulders`, `handsArm`), `syncFrameSec`, `proHighlights[]`, and `studentImprovements[]`.
  - `proModels.ts`: Clean parametric 33-landmark 3D pose keyframe generators (30 frames each, interpolated smoothly) for R/L Hitting, Pitching, and Catching with realistic benchmark targets.
  - `poseExtractor.ts`: Loads `@mediapipe/tasks-vision` `PoseLandmarker` (with local cache-friendly CDN URLs + graceful error state), seeks across `[trimStartSec, Math.min(trimEndSec, trimStartSec + 10)]` at up to 24–30fps, and returns smoothed `PoseFrame[]`.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run src/biomechanics/__tests__/biomechanics.test.ts`
  - Expected: All tests PASS.

---

### Task 3: Progress & Automated Milestone Engine + Progress Tab UI

**Files:**
- Create: `src/progress/milestoneEngine.ts`
- Create: `src/components/progress/ProgressTab.tsx`
- Test: `src/progress/__tests__/milestoneEngine.test.ts`

**Interfaces:**
- Consumes: `ProgressPlan`, `WorkoutPlan`, `NutritionPlan`, `MetricReading`, `MilestoneThreshold` from `src/types/domain.ts`.
- Produces:
  - `computeBaselineDelta(metric: 'maxMph' | 'exitVelo' | 'popTimeSec' | 'powerTransferScore' | 'quicknessScore', baseline: number | undefined, current: number | undefined): { delta: number; improved: boolean; formatted: string } | null` in `src/progress/milestoneEngine.ts`.
  - `evaluateProgressMilestones(progress: ProgressPlan, workouts: WorkoutPlan, nutrition: NutritionPlan, latestPowerScore?: number): { updatedProgress: ProgressPlan; newlyUnlockedLabels: string[]; goalTierAdvanced: boolean }` in `src/progress/milestoneEngine.ts`.
  - `ProgressTab` React component (`props: { student, progress, isCoach, onLogMetric, onUpdateBaseline, onAddCustomThreshold }`) in `src/components/progress/ProgressTab.tsx`.

- [ ] **Step 1: Write failing tests in `src/progress/__tests__/milestoneEngine.test.ts`**
  - Test `treats_lower_pop_time_as_positive_improvement`: `computeBaselineDelta('popTimeSec', 2.15, 1.96)` returns `{ delta: -0.19, improved: true, formatted: '-0.19s' }`; `computeBaselineDelta('maxMph', 78, 81.5)` returns `{ delta: 3.5, improved: true, formatted: '+3.5 MPH' }`.
  - Test `auto_updates_strength_nutrition_and_power_thresholds`: passing completed workout check-offs, completed nutrition check-offs, and a new `latestPowerScore = 88` marks *Strength Threshold*, *Nutrition & Strength Threshold*, and *Power Transfer Threshold* completed and returns their labels in `newlyUnlockedLabels`.
  - Test `advances_to_next_goal_tier_when_pie_reaches_100_percent`: when all slices in `currentGoal.thresholds` are met, archives `currentGoal` into `completedGoals`, increments `tierNumber`, generates the next incremental goal tier with fresh stepping-stone thresholds, and sets `goalTierAdvanced: true`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run src/progress/__tests__/milestoneEngine.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `milestoneEngine.ts` and `ProgressTab.tsx`**
  - `milestoneEngine.ts`: Implement inverted-metric delta helper (`popTimeSec` lower = better), threshold recalculation across Strength, Quickness, Nutrition & Strength, Power Transfer, and Metric Checkpoint categories, and automatic tier rollover at 100%.
  - `ProgressTab.tsx`: Build the dark HUD Progress view featuring:
    - Baseline vs. Current cards (Max MPH, Exit Velo, Pop-Time, Power Transfer Score) with green improvement delta badges + Coach "Log Reading / Update Baseline" drawer.
    - Interactive SVG Multi-Metric Trend Graph (toggle pills for Max MPH / Exit Velo / Pop-Time / Power Score, dashed Baseline reference line, hover/tap point tooltips).
    - Glowing **Next-Goal Pie Chart** (SVG segmented radial pie chart with glowing filled slices for completed micro-thresholds, animated percentage center readout, and clickable threshold checklist right beside it showing exact progress like `3 / 4 Lifting Sessions` or `82% / 85% Transfer`).

- [ ] **Step 4: Run tests and typecheck to verify pass**
  - Run: `npx vitest run src/progress/__tests__/milestoneEngine.test.ts` and `npx tsc --noEmit`
  - Expected: All tests PASS, 0 TypeScript errors.

---

### Task 4: Video Studio, Fixed Bottom Control Dock, S-Pen Canvas & Universal Voiceover Breakdown

**Files:**
- Create: `src/media/audioEncoder.ts`
- Create: `src/components/video/BottomControlDock.tsx`
- Create: `src/components/video/SPenCanvas.tsx`
- Create: `src/components/video/VideoStudioTab.tsx`
- Test: `src/media/__tests__/audioEncoder.test.ts`

**Interfaces:**
- Consumes: `VideoClip`, `MechanicMode`, `CameraAngle`, `MarkupStroke`, `VoiceoverBreakdown`, `BreakdownEvent`, `BiomechanicsReport` from `src/types/domain.ts`; `extractPoseFromVideo` & `evaluateMechanics` from Task 2.
- Produces:
  - `encodePcmToWavBlob(samples: Float32Array, sampleRate: number): Blob` in `src/media/audioEncoder.ts`.
  - `selectBestVideoMimeType(isTypeSupported?: (mime: string) => boolean): string` in `src/media/audioEncoder.ts`.
  - `clampTrimWindow(startSec: number, endSec: number, durationSec: number, maxWindowSec?: number): { trimStartSec: number; trimEndSec: number }` in `src/media/audioEncoder.ts`.
  - `BottomControlDock` component shared across `VideoStudioTab` and `DeepAnalysisTab`.
  - `SPenCanvas` component with Pointer Events, Palm Rejection Lock, pressure-sensitive Bezier ink, Pen / Line / Angle / Circle tools, Undo / Clear.
  - `VideoStudioTab` component supporting live camera recording (with framing guide), file/240fps import, trim handles, S-Pen drawing, voiceover breakdown recording & synced replay, and "Run Deep Analysis".

- [ ] **Step 1: Write failing tests in `src/media/__tests__/audioEncoder.test.ts`**
  - Test `encodes_valid_universal_riff_wav_blob`: encodes a 1600-sample `Float32Array` at `16000` Hz, inspects bytes `0..3 === 'RIFF'`, `8..11 === 'WAVE'`, `12..15 === 'fmt '`, `36..39 === 'data'`, and asserts `blob.type === 'audio/wav'` and exact byte length `44 + 1600 * 2`.
  - Test `prefers_h264_mp4_over_webm_for_cross_device_video`: passes mock `isTypeSupported` returning true for both `video/mp4;codecs=avc1` and `video/webm;codecs=vp9` and asserts `video/mp4;codecs=avc1` wins; falls back to `video/webm` when MP4 is unsupported.
  - Test `clamps_trim_window_to_10_seconds_max`: calling `clampTrimWindow(5, 45, 60, 10)` returns `{ trimStartSec: 5, trimEndSec: 15 }`, and negative/inverted bounds clamp safely within `[0, durationSec]`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run src/media/__tests__/audioEncoder.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `audioEncoder.ts`, `BottomControlDock.tsx`, `SPenCanvas.tsx`, and `VideoStudioTab.tsx`**
  - `audioEncoder.ts`: Pure RIFF/WAVE 16-bit mono PCM encoder (works cleanly with `AudioContext` + `ScriptProcessor`/`AudioWorklet` fallback during voiceover capture so iPhone Safari always plays coach voiceovers), codec selector, and 10s trim window clumper.
  - `BottomControlDock.tsx`: Unmistakable high-contrast bottom dock with: Rewind (`-1s` & frame-back), Play/Pause, Slow-Mo speed selector (`1x`, `0.5x`, `0.25x`, `0.1x`), full-width Scrub Slider with colored phase markers, S-Pen Draw toggle, and Voiceover Record/Replay toggle.
  - `SPenCanvas.tsx`: `touch-action: none`, Palm Rejection Lock (auto-enables when `e.pointerType === 'pen'`; rejects touch when locked so palm rests freely on Samsung tablets), pressure-weighted smooth strokes, Line, Angle Protractor (live degree readout!), Circle, Color Swatches (`#00E5FF`, `#22C55E`, `#EAB308`, `#EF4444`, `#FFFFFF`), Undo, Clear.
  - `VideoStudioTab.tsx`: Integrates live camera capture (with translucent open-side framing guide + Hitting/Pitching/Catching & Camera Angle selectors), file import, trim handles, S-Pen canvas, Voiceover Breakdown recorder/player (records audio + timestamped scrub/speed/stroke/tab events), clip list sidebar, and sample-video synthetic canvas playback for built-in demo clips so demo clips scrub smoothly alongside real videos!

- [ ] **Step 4: Run tests and typecheck to verify pass**
  - Run: `npx vitest run src/media/__tests__/audioEncoder.test.ts` and `npx tsc --noEmit`
  - Expected: All tests PASS, 0 TypeScript errors.

---

### Task 5: Futuristic Glowing Holographic Deep Analysis Tab & Pro Compare Lab

**Files:**
- Create: `src/components/hologram/hologramUtils.ts`
- Create: `src/components/hologram/HologramScene.tsx`
- Create: `src/components/hologram/DeepAnalysisTab.tsx`
- Create: `src/components/pro/ProCompareTab.tsx`
- Test: `src/components/hologram/__tests__/hologramUtils.test.ts`

**Interfaces:**
- Consumes: `PoseFrame`, `BiomechanicsReport`, `PowerTier`, `MechanicMode`, `ProReference`, `VideoClip` from `src/types/domain.ts`; `getBuiltInProModel` from Task 2; `BottomControlDock` & `SPenCanvas` from Task 4.
- Produces:
  - `POWER_TIER_COLORS: Record<PowerTier, { hex: string; glow: string; label: string }>` and `landmarksToHologramPose(frame: PoseFrame, mirrorX?: boolean)` in `src/components/hologram/hologramUtils.ts`.
  - `HologramScene` component (Three.js Fresnel translucent cyan/blue anatomical figure + glowing internal kinetic network + Green/Yellow/Orange/Red joint power halos + hand-inferred bat/release arc + optional gold/white Pro Ghost Overlay + Canvas2D fallback).
  - `DeepAnalysisTab` component (dark sci-fi HUD flanking `HologramScene` with Left Weight-Load/Transfer-Curve HUD, Right Power-Loss Joint Diagnostics HUD, Camera angle presets `Match Video | 3/4 | Front | Overhead`, S-Pen markup overlay support, and shared `BottomControlDock`).
  - `ProCompareTab` component (Synced Side-by-Side and Hologram Ghost Overlay modes, sync-frame alignment slider, Coach Pro Clip uploader, and "What the Pro Does Right" vs. "Where [Student] Can Improve" cards).

- [ ] **Step 1: Write failing tests in `src/components/hologram/__tests__/hologramUtils.test.ts`**
  - Test `maps_power_tiers_to_exact_diagnostic_colors`: asserts `green -> '#22C55E'`, `yellow -> '#EAB308'`, `orange -> '#F97316'`, `red -> '#EF4444'`.
  - Test `normalizes_landmarks_into_centered_3d_hologram_space`: converts a sample 33-landmark `PoseFrame` into centered upright 3D coordinates where pelvis sits near origin height and ground feet rest at `y = 0`, returning finite segment endpoints and bat/release vectors.
  - Test `handles_empty_or_partial_pose_frame_gracefully`: returns a safe neutral athletic stance fallback instead of throwing or returning `NaN`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run src/components/hologram/__tests__/hologramUtils.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `hologramUtils.ts`, `HologramScene.tsx`, `DeepAnalysisTab.tsx`, and `ProCompareTab.tsx`**
  - `HologramScene.tsx`: Build the custom GLSL Fresnel X-Ray holographic shader (electric cyan `#00E5FF` rim glow + deep translucent cobalt core + subtle holographic scanline shimmer) applied to sculpted anatomical torso, ribcage, pelvis, head/neck, upper/lower limbs, and hands rigged live to the 33 landmarks; render glowing internal spine/kinetic-chain tubes pulsing from rear foot → hips → core → shoulders → hands; mount volumetric additive glow spheres on key joints colored dynamically by that frame's `PowerTier` (`Green/Yellow/Orange/Red`); draw hand-inferred glowing holographic bat (Hitting) or release trajectory arc (Pitching/Catching); support optional gold/white translucent Pro Ghost Overlay mesh; include full Canvas2D holographic fallback if WebGL context creation fails.
  - `DeepAnalysisTab.tsx`: Match the sci-fi telemetry HUD aesthetic from the coach's reference image—Left HUD (Weight Load Rear%/Front% glowing bars, ground-load rings, live Transfer Curve SVG with scrub playhead, active Phase badge), Center Hologram Stage (with `Match Video`, `3/4`, `Front`, `Overhead` presets + optional S-Pen overlay), Right HUD (Overall Power Score ring, color-coded Joint Diagnostics list, Priority Fix drill card), anchored above `BottomControlDock`.
  - `ProCompareTab.tsx`: Side-by-side synced playback AND Hologram Ghost Overlay toggle, sync-frame offset control, Coach Pro Reference Clip import button, and clear side-by-side "What the Pro Does Right" (green) vs. "Where [Student] Can Improve" (yellow/orange/red) coaching cards.

- [ ] **Step 4: Run tests and typecheck to verify pass**
  - Run: `npx vitest run src/components/hologram/__tests__/hologramUtils.test.ts` and `npx tsc --noEmit`
  - Expected: All tests PASS, 0 TypeScript errors.

---

### Task 6: Auth Gate, Coach Dashboard, Tabbed Student Hub & Full App Shell

**Files:**
- Create: `src/components/auth/AuthScreen.tsx`
- Create: `src/components/coach/CoachDashboard.tsx`
- Create: `src/components/layout/MorningQuoteBanner.tsx`
- Create: `src/components/tabs/WorkoutsTab.tsx`
- Create: `src/components/tabs/NutritionTab.tsx`
- Create: `src/components/tabs/UpdatesTab.tsx`
- Create: `src/components/tabs/ProfileTab.tsx`
- Modify: `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`
- Test: `src/components/__tests__/workflowIntegration.test.tsx`

**Interfaces:**
- Consumes: `getDataService` from Task 1; `evaluateMechanics` from Task 2; `evaluateProgressMilestones` & `ProgressTab` from Task 3; `VideoStudioTab` from Task 4; `DeepAnalysisTab` & `ProCompareTab` from Task 5.
- Produces: Complete end-to-end interactive DiamondIQ web application running cleanly in `npm run dev` and `npm run build`.

- [ ] **Step 1: Write failing integration tests in `src/components/__tests__/workflowIntegration.test.tsx`**
  - Test `blocks_public_student_signup_and_renders_login_form`: renders `<App />` unauthenticated; verifies Email + Password sign-in inputs and "For Coaches — Get Access" button exist, with NO public student registration form.
  - Test `coach_provisions_student_and_student_tabs_render`: logs in as demo coach, opens Coach Dashboard, creates a new student login + password, confirms Copy Credentials card shows exact email & password, switches into that student's workspace, and verifies all 8 tabs (`Video`, `Deep Analysis`, `Pro Compare`, `Workouts`, `Nutrition`, `Progress`, `Updates`, `Profile`) render cleanly.
  - Test `workout_checkoff_automatically_updates_progress_pie_chart`: toggles a workout exercise check-off and verifies the Progress tab's milestone threshold count / pie completion percentage increments automatically.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run src/components/__tests__/workflowIntegration.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement `AuthScreen`, `CoachDashboard`, `MorningQuoteBanner`, `WorkoutsTab`, `NutritionTab`, `UpdatesTab`, `ProfileTab`, and `App.tsx`**
  - `AuthScreen.tsx`: Sleek dark obsidian athletic login card (`Email` + `Password` sign-in), `"For Coaches — Get Access"` Stripe subscription modal, plus one-tap Demo Quick Login chips (Demo Coach / Demo Hitter / Demo Pitcher / Demo Catcher) visible only when running in Local/Demo Mode.
  - `CoachDashboard.tsx`: Top Morning Motivational Quote editor (today's quote, date picker, morning push send hour, live lock-screen notification preview), Roster Grid with Power Score badges & unread upload pills, **+ Add Student (Provision Login & Password)** modal with password generator and 1-tap Copy Credentials Card, Quick Live Record launcher, and Coach Billing/Plan panel.
  - `MorningQuoteBanner.tsx`: Prominent morning quote card shown to students every morning + one-tap "Enable Lock-Screen Morning Alerts" button (with clear iOS "Add to Home Screen" guidance when on iOS Safari).
  - `WorkoutsTab.tsx` & `NutritionTab.tsx`: Clean coach authoring (add/edit exercises, sets/reps/cues, calorie/protein/carb/hydration targets, meal blocks) + student interactive check-offs that immediately run `evaluateProgressMilestones`, save updated progress, and emit an automatic milestone celebration in `Updates` whenever a pie slice unlocks!
  - `UpdatesTab.tsx` & `ProfileTab.tsx`: Real-time feed with clickable links straight to newly analyzed videos + student-editable profile bio/PRs/goals/timezone/password update.
  - `App.tsx`: Full responsive shell (tablet-landscape optimized for Samsung S-Pen + mobile-friendly bottom/top tab strip for student phones), demo role-preview switcher, and unified state sync.

- [ ] **Step 4: Run full frontend test suite and production Vite build**
  - Run: `npx vitest run` and `npm run build`
  - Expected: All tests PASS and `npm run build` produces clean production bundle in `dist/` with 0 TypeScript or Vite errors.

---

### Task 7: Firebase Blaze Backend (Security Rules + Cloud Functions v2 for Provisioning, FCM Morning Push & Stripe Billing)

**Files:**
- Create: `firebase.json`, `storage.rules`
- Create: `firestore.rules` *(MUST be authored by invoking the `firestore-rules-author` subagent)*
- Create: `functions/package.json`, `functions/tsconfig.json`, `functions/src/logic.ts`, `functions/src/index.ts`
- Create: `docs/FIREBASE_SETUP.md`
- Test: `functions/src/__tests__/functions.test.ts`

**Interfaces:**
- Consumes: Multi-tenant Firestore schema (`coaches/{coachId}/...`), `DailyQuote`, and Auth Custom Claims contract (`{ role: 'coach' | 'student', coachId, studentId? }`) from Task 1.
- Produces:
  - Deployed-ready Cloud Functions v2: `provisionStudentAccount` (Callable), `sendDailyMotivationalQuotes` (Cloud Scheduler hourly FCM push), `createCoachCheckoutSession` (Callable), `createBillingPortalSession` (Callable), `stripeWebhook` (HTTPS).
  - Pure testable backend logic in `functions/src/logic.ts`: `canCoachProvisionStudents(coachDoc, founderEmails)`, `shouldSendMorningQuoteNow(nowUtc, timezone, targetHour)`, `resolveDailyQuoteForCoach(dateKey, customQuoteDoc, quoteBank)`.
  - Verified `firestore.rules` (via `firestore-rules-author`) and `storage.rules` enforcing strict coach/student isolation.

- [ ] **Step 1: Delegate `firestore.rules` authoring to `firestore-rules-author` subagent**
  - Invoke `firestore-rules-author` with the exact multi-tenant schema from Section 5.6 of the spec, specifying strict custom-claim isolation (`role`, `coachId`, `studentId`), active subscription/founder write gating for coaches, and student-scoped write permissions (own bio/push-token, workout/nutrition check-offs, uploaded videos, update replies; zero cross-tenant reads).

- [ ] **Step 2: Write failing tests in `functions/src/__tests__/functions.test.ts`**
  - Test `allows_founder_or_active_coach_and_blocks_past_due`: verifies `canCoachProvisionStudents` returns `true` for `isFounder` or `subscriptionStatus === 'active' | 'trialing'` and `false` for `'past_due' | 'canceled'`.
  - Test `matches_student_local_morning_hour_across_timezones`: tests `shouldSendMorningQuoteNow` for `America/New_York`, `America/Chicago`, and `America/Los_Angeles` at UTC boundaries.
  - Test `resolves_custom_quote_else_rotates_bank`: verifies custom coach quote for `YYYY-MM-DD` overrides bank rotation and bank returns a non-empty quote for any date.

- [ ] **Step 3: Run functions tests to verify failure**
  - Run: `npm --prefix functions test`
  - Expected: FAIL (`logic.ts` not implemented).

- [ ] **Step 4: Implement `functions/src/logic.ts`, `functions/src/index.ts`, `storage.rules`, `firebase.json`, and `docs/FIREBASE_SETUP.md`**
  - Implement all 5 Cloud Functions v2 cleanly with input validation, Admin SDK custom claims, FCM multicast lock-screen notification sending with automatic stale-token pruning, and Stripe webhook signature verification.
  - Write `docs/FIREBASE_SETUP.md` documenting `.env` setup, `FOUNDER_COACH_EMAILS`, Stripe keys, FCM VAPID key, and `firebase deploy`.

- [ ] **Step 5: Run all tests & builds across root app and `functions/`**
  - Run: `npx vitest run`, `npm run build`, `npm --prefix functions test`, and `npm --prefix functions run build`
  - Expected: All unit/integration tests PASS and both builds succeed with 0 errors.
