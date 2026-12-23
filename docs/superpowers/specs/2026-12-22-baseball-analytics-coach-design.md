# DiamondIQ — Baseball Coaching, S-Pen Video Lab & Holographic Biomechanics Design

**Date:** 2026-12-22  
**Status:** Approved by Coach (with Progress Tab added)  
**Target Workspace:** `C:\Users\johnp\.gemini\antigravity\scratch\diamond-iq`

---

## 1. Intent & Why

Baseball coaches running both in-person lessons and virtual coaching need a tool that feels effortless at the batting cage or bullpen while delivering unmistakable "sports-science lab" value to players and parents. Existing video apps are either cluttered, lack real-time S-Pen drawing ergonomics, omit holistic athlete management (lifting + nutrition + daily touchpoints), or fail to visually show *where* power is being lost during a swing or throw.

**DiamondIQ** is a multi-coach-ready baseball coaching platform combining:
1. A dead-simple **live video & S-Pen markup studio** for **Hitting**, **Pitching**, and **Catching** mechanics (with synchronized voiceover breakdown recording for virtual coaching, architected modularly so additional position throws can be added later).
2. A futuristic **Deep Analysis** tab that transforms the student's actual swing or throw into a **glowing blue holographic digital athlete** on a dark telemetry HUD (modeled on the coach's holographic anatomy reference), lighting up weight load, weight transfer, and **Green / Yellow / Orange / Red** power-loss markers in real time.
3. A **Pro Compare** lab contrasting pro execution against student improvement opportunities.
4. A **cloud-synced Coach Dashboard & Tabbed Student Hub** where each coach provisions their students' logins and passwords, sends **daily lock-screen motivational quote push notifications** every morning, and manages each student's **weight lifting** and **nutrition** plans—while supporting **paid subscription access** so other coaches can sign up and run their own private rosters.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Intuitive Live Controls:** Unmistakable, touch- and S-Pen-ready controls anchored along the bottom of the video and Deep Analysis stage: **Rewind**, **Play/Pause**, **Slow-Mo speed (`1x`, `0.5x`, `0.25x`, `0.1x`)**, **Frame Scrub Slider**, **S-Pen Draw/Markup**, and **Voiceover Breakdown Record**.
- **True S-Pen Support:** Pointer Events tuned for Samsung S-Pen (`pointerType === 'pen'`), palm rejection while drawing, smooth pressure-sensitive strokes, shape tools (freehand, line, angle, circle), color swatches, undo/clear, and timestamped markup persistence.
- **Hitting, Pitching & Catching Mechanics (Extensible):** v1 delivers dedicated biomechanical models, phase checkpoints, and Pro References for **Hitting**, **Pitching (Mound)**, and **Catching (Stance → Exchange/Transfer → Footwork → Throw-Down)**, using a clean strategy registry so infield/outfield throwing rubrics can plug in later without refactoring.
- **Holographic Deep Analysis:** Real-time 3D/2.5D glowing translucent blue holographic human figure driven frame-by-frame by the student's actual pose from the video, showing live weight load (Back % / Front %), weight transfer trajectory, and **Green / Yellow / Orange / Red** joint & kinetic-chain power-loss markers surrounded by HUD readouts.
- **Pro Comparison:** Compare a student's swing or throw against built-in Pro Biomechanical Reference Models (Hitting, Pitching, Catching; right/left-handed) and coach-imported pro reference clips, surfacing plain-English "What the Pro Does Right" and "Where Your Student Can Improve" callouts.
- **Multi-Coach SaaS + Closed Student Provisioning:**
  - **Expandable to Other Coaches (Paid Access):** Coaches can sign up for their own isolated workspace and unlock full coaching access via a **Stripe Subscription** (with a founder/owner bypass flag for your own account).
  - **Coach-Provisioned Student Logins (Coach-Specified):** Students cannot publicly self-register. Each active coach creates each student's **login (email) and password** from their Coach Dashboard via a secure backend Cloud Function and sends those credentials to the student/parent to access the web app.
- **Lock-Screen Morning Motivational Push Notifications (Coach-Specified):** Students receive a scheduled **morning push notification** right on their phone lock screen (default 7:30 AM local time) displaying their coach's daily motivational quote (or auto-rotated baseball quote bank)—no need to open the app first—plus the quote banner inside the app.
- **Immediate Usability + Production Cloud Backend:** Backed by **Firebase Blaze** (Auth + Custom Claims, Firestore real-time sync, Cloud Storage, Cloud Functions v2, Cloud Scheduler, FCM Web Push, Stripe Billing webhook) PLUS a complete **Local / Demo Mode** (IndexedDB + pre-seeded coach/student accounts, sample 3D sequences, plans, and quotes) so every single feature can be run and verified immediately before attaching live Firebase/Stripe keys.

### Non-Goals
- No physical force-plate or wearable sensor hardware integration in v1 (weight load and transfer are optical biomechanical estimates from video pose tracking, labeled transparently).
- No bundled copyrighted MLB broadcast footage (ships with parametric/3D Pro Reference Models + a coach-managed Pro Reference Clip uploader/library).
- No native App Store / Google Play binaries in v1 (delivered as an installable cross-device PWA with Web Push lock-screen notifications).
- No infield/outfield positional throwing rubrics in v1 (scoped to **Hitting, Pitching, and Catching** first; modular architecture allows adding more later).
- No server-side video transcoding farm in v1 (cross-device compatibility is handled cleanly on the client).

### Anti-Goals (Failure Conditions)
- Tiny, buried, or ambiguous video controls during a live lesson.
- A plain 2D stick-figure skeleton in Deep Analysis instead of the futuristic glowing translucent blue holographic athlete + kinetic energy pathways + dark HUD aesthetic.
- Accidental palm marks or page scrolling while drawing with the S-Pen.
- Voiceover breakdowns failing to play on student iPhones (Safari) after being recorded on a Samsung tablet (Chrome).
- Cross-tenant data leaks between different coaches' rosters, or uninvited public users self-registering as students.

---

## 3. Approaches Considered & Chosen

| Approach | Summary | Trade-offs | Status |
|---|---|---|---|
| **1. Installable Web App (PWA) + Firebase Blaze Backend (Functions + FCM + Stripe)** | React + TypeScript + Vite PWA installable on Samsung tablets, iPhones, Androids, and laptops; S-Pen Pointer Events; on-device MediaPipe Pose + Three.js holographic renderer; Firebase Auth (Custom Claims) + Firestore + Storage + Cloud Functions v2 + FCM lock-screen push + Stripe coach subscriptions (with Local/Demo fallback). | Requires Firebase Blaze pay-as-you-go plan (generous free quotas for low traffic) and Stripe account when launching publicly; live browser recording caps around 30–60fps (240fps Samsung gallery import supported); iOS students tap "Add to Home Screen" once to enable lock-screen push notifications. | **Selected by Coach** |
| **2. Installable Web App (PWA) + Supabase (SQL)** | Same PWA frontend backed by PostgreSQL + Supabase Auth/Storage/Edge Functions. | Slightly higher setup overhead for real-time + FCM push integration compared to Firebase's unified FCM/Functions/Firestore stack. | Rejected |
| **3. Native iOS & Android App (React Native / Expo)** | Native binaries via App Store & Google Play with native high-FPS camera APIs and OS notifications. | Heavy build/review cycle, paid developer accounts, slower iteration on 3D holographic shaders and S-Pen canvas. | Rejected |

---

## 4. Multi-Coach SaaS, Provisioned Student Auth & Tab Architecture

### 4.1 Multi-Coach Access & Paid Subscriptions
- **Coach Onboarding & Billing:**
  - Public landing/sign-in screen has **Sign In (Coach or Student)** plus a dedicated **"For Coaches — Get Access"** button.
  - A new coach creates a Coach account and completes **Stripe Checkout** (monthly/annual coach plan via Cloud Function `createCoachCheckoutSession`). A `stripeWebhook` Cloud Function updates `coaches/{coachId}.subscriptionStatus` (`active` | `trialing` | `past_due` | `canceled`) and sets verified Auth Custom Claims (`{ role: 'coach', coachId }`).
  - **Founder / Owner Account:** Configured via server environment variable (`FOUNDER_COACH_EMAILS`) so your own coach account is automatically granted permanent active access with zero billing friction.
  - **Access Gating:** Coaches with an active subscription (or founder status) have full access to the Coach Dashboard, student provisioning, and billing portal (`createBillingPortalSession`). Students whose coach is active always access the app for free under their coach's subscription.
- **Closed Student Provisioning (Coach-Specified):**
  - Students have **no self-registration form**.
  - From the Coach Dashboard (`+ Add Student`), the coach enters the student's Name, Login Email, and Initial Password (or clicks **Generate Password**).
  - Calls the authenticated Cloud Function `provisionStudentAccount`, which uses the Firebase Admin SDK to create the Firebase Auth user, assign verified Custom Claims (`{ role: 'student', coachId, studentId }`), write `coaches/{coachId}/students/{studentId}`, and return a one-tap **Copy Credentials Card** (App URL + Login Email + Password) for the coach to text/email to the client.
  - Students can change their password after logging in via the `Profile` tab.
- **Local / Demo Mode:** Works completely offline/locally with pre-seeded coach and student logins, a simulated subscription billing preview, simulated morning push preview, and a 1-click Coach/Student switcher for instant testing before connecting Firebase/Stripe keys.

### 4.2 Coach Dashboard
- **Top Strip:** Today's **Morning Motivational Quote** manager (edit today's quote, schedule future dates, pick morning send time, or rely on automatic daily rotation from the 60+ baseball mindset quote bank; shows scheduled lock-screen delivery status).
- **Quick Actions:** `+ Add Student (Create Login)`, `Live Record` (pick student + Hitting/Pitching/Catching → camera), `Pro Library`, `Billing / Plan`.
- **Roster Grid:** Student cards showing photo/initials, position, bats/throws, latest Power Transfer Score badge (Green/Yellow/Orange/Red), unreviewed remote uploads badge, login email, and last activity timestamp.

### 4.3 Student Tabbed Workspace ("All Under Tabs")
Both Coach (when inspecting a student) and Student (when logged in) use the exact same clean tabbed workspace:

1. **`Video`** — Live camera capture (with subtle camera-angle framing guide) or gallery import/upload, **Start/End Trim Handles** to isolate a single rep (≤10s analysis window), clip library drawer (filter by Hitting / Pitching / Catching), S-Pen real-time drawing overlay, voiceover breakdown recorder/player, and the fixed bottom control dock.
2. **`Deep Analysis`** — Futuristic dark HUD stage rendering the glowing blue 3D holographic athlete driven by the active clip's tracked pose frames, with real-time weight load, weight transfer, and Green/Yellow/Orange/Red power-loss markers—controlled by the exact same bottom playback/slow-mo/scrub dock.
3. **`Pro Compare`** — Side-by-side or translucent ghost-overlay comparison between the student's clip and a Pro Reference (built-in 3D Pro Model or Coach-uploaded Pro Clip), synced at a key event frame (*Foot Plant* / *Contact* / *Release* / *Exchange*), paired with automated "What the Pro Does Right" vs. "Where [Student] Can Improve" cards.
4. **`Workouts`** — Weight lifting & athletic training plan organized by day/focus (Lower Power, Rotational Core, Arm Care, Mobility). Coach adds/edits exercises (sets, reps, load/RPE, cues); Student checks off completed exercises in real time.
5. **`Nutrition`** — Daily fueling targets (calories, protein, carbs, hydration oz) + structured meal blocks (Morning, Pre-Training, Post-Training, Game Day) + coach guidance notes + student daily check-offs.
6. **`Progress`** — Automated milestone & performance hub capturing each athlete's **initial baseline** (Max MPH, Exit Velo, Pop-Time, Power Transfer Score, Quickness) and updating automatically as milestones are reached. Displays a **metric trend graph** (tracking gains from baseline over time) alongside a **Next-Goal Pie Chart** that fills up slice-by-slice as the athlete crosses achievable incremental thresholds (e.g., *Strength Threshold*, *Quickness Threshold*, *Nutrition & Fueling Threshold*, *Power Transfer Threshold*, *Consistency Threshold*)—automatically advancing to the next goal tier once filled.
7. **`Updates`** — Real-time coaching feed showing daily coach check-ins, links to newly analyzed breakdowns, plan updates, milestone unlocks, and two-way replies.
8. **`Profile`** — Student-editable athlete profile (photo, age, grad year, position, bats/throws, height, weight, baseline & current PRs, goals, morning push notification toggle & timezone, password update).

---

## 5. Core Subsystem Designs

### 5.1 Video Studio, Bottom Controls, Trim Window & Cross-Device Compatibility
- **Video Sources & Rep Trim Window:**
  - **Live Camera Capture:** `getUserMedia` (rear camera default, 60fps preferred) with a translucent **Open-Side Framing Guide** and **Camera Angle tag** (`Side View (Recommended)` | `Front` | `Behind`).
  - **Gallery Import / Student Upload:** Accepts `.mp4`, `.mov`, `.webm` (including 240fps Samsung Slow-Mo clips).
  - **Single-Rep Trim Window (`[trimStartSec, trimEndSec]`):** Dual-handle trim bar isolates one swing, pitch, or catcher throw (≤10s active window) before running Deep Analysis so mobile extraction stays fast and phase detection stays accurate.
- **Fixed Bottom Control Dock (Coach-Specified — High Priority):**
  - Bold, high-contrast, labeled buttons directly beneath the video and Deep Analysis stage:
    - **Rewind (`-1s` / frame-back step)**
    - **Play / Pause**
    - **Slow-Mo Speed Selector** (`1x`, `0.5x`, `0.25x`, `0.1x`)
    - **Full-Width Frame Scrub Slider** (with phase markers: *Load*, *Foot Plant / Exchange*, *Contact / Release*)
    - **S-Pen Draw / Markup Toggle** (opens compact ink toolbar: Freehand Pen, Straight Line, Angle Protractor, Circle, Colors, Undo, Clear, Palm-Reject Lock)
    - **Voiceover Breakdown Button** (records/replays coach voice + live scrubbing + S-Pen drawing)
- **S-Pen Precision:**
  - HTML5 Pointer Events with `touch-action: none` on the active canvas.
  - **Palm Rejection Lock:** Auto-activates on stylus detection so only `pointerType === 'pen'` (or mouse on desktop) draws while resting a palm on the Samsung screen.
  - Pressure-sensitive smooth Bezier strokes stored in normalized `0..1` coordinates with timestamp windows.
- **Cross-Device Codec Compatibility (Samsung Chrome ↔ iPhone Safari):**
  - **Voiceover Audio:** Client-encoded universal **WAV (16kHz mono PCM)** or **MP4/AAC** (never Chrome-only `.webm/opus`) so iPhone Safari plays every coach breakdown flawlessly with zero transcoding server.
  - **Live Video Capture:** Prefers `video/mp4;codecs=avc1` via `MediaRecorder.isTypeSupported`, falling back to `video/webm`, with a friendly format tip if an older HEVC `.mov` fails browser decode.
  - **Synchronized Breakdown Playback:** Stores the universal audio track + lightweight timed action stream `(elapsedMs, videoTime, playbackRate, strokeEvent, activeTab)` so students watch the coach scrub, draw, and switch into Deep Analysis in lockstep with their voice.

### 5.2 Biomechanics Engine (Hitting, Pitching & Catching — Modular Registry)
- **Pose Extraction:** Runs `@mediapipe/tasks-vision` `PoseLandmarker` (33 2D + 3D world landmarks) locally in the browser across the trimmed window (up to 30fps, cached on the video record; WASM/model files cached locally by the browser).
- **Weight Load & Transfer Estimation:**
  - Weighted Center of Mass (CoM) projected onto the rear-to-lead ankle base of support (handedness & camera-angle aware) outputs continuous **Rear Foot % / Front Foot %** load (`0–100%`), CoM velocity, and kinematic sequence timing (pelvis → torso → arm/hands).
  - Clearly labeled as an optical biomechanical estimate with an angle-confidence badge for non-side views.
- **Four-Tier Power-Loss Color Scale (Coach-Specified):**
  - **Green (`85–100`):** Optimal load & energy transfer.
  - **Yellow (`65–84`):** Minor leak — slight timing drift or small posture break.
  - **Orange (`45–64`):** Moderate power loss — noticeable breakdown costing bat speed, velocity, or pop-time.
  - **Red (`0–44`):** Major power loss — priority mechanical disconnect.
- **Mode-Specific Diagnostic Checkpoints (Plug-In Strategy Pattern for Future Expansion):**
  - **Hitting (4 Phases):** *Load/Coil* (rear-foot bias 60–75%, rear knee hinge, head stability) → *Stride/Separation* (CoM shift without head lunge, hip-shoulder X-factor) → *Front-Side Block* (lead leg brace, pelvis-before-torso peak) → *Contact/Extension* (posture tilt, hands-inside-ball connection, energy delivery).
  - **Pitching — Mound (4 Phases):** *Gather/Balance* (peak leg-lift stability over rubber) → *Back-Leg Load & Drive* (rear hip hinge & slope drive) → *Foot Strike & Separation* (stride length, hip-shoulder X-factor, arm-up timing/drag check) → *Front-Leg Block & Release* (lead knee brace/extension, trunk forward tilt, release transfer).
  - **Catching — Throw-Down & Transfer (4 Phases):** *Receiving Stance & Load* (athletic low hip base, balanced weight ready to explode) → *Quick Exchange & Right-Foot Replace* (compact glove-to-hand transfer near ear/chest, hips staying low without popping tall early) → *Directional Stride & Separation* (linear gain toward 2B/target, front shoulder closed, compact arm path) → *Front-Side Block & Release* (firm front leg, clean trunk rotation & follow-through velocity transfer).

### 5.3 Deep Analysis Tab — Futuristic Glowing Holographic Renderer
Modeled directly on the coach's uploaded reference image:
- **Visual Aesthetic:**
  - Deep obsidian background (`#050914`) with perspective floor grid and soft volumetric backdrop glow.
  - **Glowing Translucent Cyan/Blue 3D Anatomical Figure (Three.js + WebGL):** Sculpted anatomical body volumes (head/neck, ribcage/torso, pelvis, upper/lower arms, hands, thighs, calves, feet) rendered with a custom **Fresnel X-Ray Hologram Shader** (luminous cyan `#38BDF8`/`#00E5FF` rim glow, translucent electric-blue core, subtle anatomical mesh contour).
  - **Hand-Inferred Stylized Bat / Ball Arc:** Translucent cyan holographic bat inferred from grip/wrist landmarks (Hitting) or glowing release velocity vector (Pitching/Catching) for locked 60fps tablet performance.
  - **Internal Kinetic Energy Network & Power-Loss Hotspots:** Glowing internal spine and active kinetic-chain lines pulse from ground → rear leg → pelvis → core → shoulders → hands, with **Green / Yellow / Orange / Red** volumetric halos lighting up joints/segments where power is gained or lost.
  - **Camera Views:** Defaults to `Match Video` angle plus `3/4 Hologram`, `Front`, and `Overhead` presets and drag-to-orbit.
- **Flanking Sci-Fi HUD Telemetry Panels:**
  - **Left HUD:** Live **Weight Load Gauge** (Rear % vs. Front % dual bars + ground-load rings), scrub-synced **Weight Transfer Curve**, and active **Phase Badge**.
  - **Right HUD:** **Overall Power Efficiency Score**, color-coded **Joint Power-Loss Breakdown** (Green/Yellow/Orange/Red), and **Priority Fix Callout**.
- **WebGL Resilience:** Graceful Canvas2D holographic fallback with identical glowing pathways and HUD panels on low-end devices.

### 5.4 Pro Compare Tab
- **Built-In Pro Biomechanical Reference Models (Zero Copyright Risk):** Parametric/keyframed 3D Pro Reference animations and target envelopes for **Hitting (R/L)**, **Pitching (R/L)**, and **Catching (R/L)**.
- **Coach Pro Reference Library:** Each coach can import their own pro video clips into their private library, tag mode & handedness, run pose analysis, and mark the sync frame.
- **Comparison Modes:** **Side-by-Side Synced** and **Hologram Ghost Overlay** (gold/white Pro wireframe over the student's glowing blue hologram).
- **Coaching Diff Cards:** Plain-English **"What the Pro Does Right"** (green) vs. **"Where [Student] Can Improve"** (yellow/orange/red).

### 5.5 Progress & Automated Milestone Engine
- **Athlete Baseline Capture:** Every student record captures an initial **Baseline Snapshot** (`maxMph`, `exitVelo`, `popTimeSec`, `powerTransferScore`, `quicknessScore`, `recordedAt`) plus a timestamped `metricHistory[]` array whenever the coach logs a new radar/exit-velo/pop-time reading or a Deep Analysis run completes.
- **Metric Trend Graph:** Clean, interactive multi-series dark-HUD chart allowing quick toggles across **Max MPH**, **Exit Velo**, **Pop-Time** (properly scaled so faster/lower times trend upward visually), and **Power Transfer Score**, always displaying delta from Baseline (e.g., `+3.5 MPH`, `-0.12s Pop-Time`).
- **Next-Goal Incremental Pie Chart:**
  - Rather than discouraging giant leaps, each active goal (e.g., *"Next Milestone: +2 MPH & 85% Transfer"* or *"Sub-2.00s Pop-Time Tier"*) is broken into **4–5 attainable incremental threshold slices** rendered as a glowing segmented pie chart that visibly fills in as each step is completed:
    - *Strength Threshold* (auto-updates from `Workouts` lifting check-offs)
    - *Quickness Threshold* (auto-updates from explosive/quickness drills or pop-time/bat-speed improvements)
    - *Nutrition & Strength Threshold* (auto-updates from `Nutrition` daily fueling/hydration streaks + lifting consistency)
    - *Mechanics / Power Transfer Threshold* (auto-updates automatically when a new **Deep Analysis** clip hits the target Power Efficiency score)
    - *Coach Verification / Metric Checkpoint* (auto-updates when a logged baseline metric crosses the incremental step)
  - Whenever a workout is checked off, a nutrition day is completed, a new metric is logged, or a Deep Analysis finishes, the **Progress Milestone Evaluator** automatically recalculates threshold progress, lights up newly completed pie slices, posts an automatic celebration item in `Updates`, and queues the next incremental goal tier once the pie reaches 100%.

### 5.6 Multi-Tenant Firebase Schema, Security & Morning Lock-Screen Push Pipeline
- **Multi-Tenant Firestore Layout:**
  - `coaches/{coachId}`: `{ ownerUid, email, displayName, academyName, subscriptionStatus, isFounder, stripeCustomerId, stripeSubscriptionId, defaultQuoteSendHour, timezone, createdAt }`
  - `coaches/{coachId}/students/{studentId}`: `{ userUid, email, name, photoUrl, age, gradYear, position, bats, throws, height, weight, goals, prs, latestPowerScore, fcmTokens[], pushEnabled, timezone, updatedAt }`
  - `coaches/{coachId}/students/{studentId}/videos/{videoId}`: `{ mode, title, source, cameraAngle, trimStartSec, trimEndSec, syncFrameSec, videoUrl, thumbnailUrl, poseBlobUrl, durationSec, analysisStatus, summaryScores, markups[], breakdowns[], createdAt }`
  - `coaches/{coachId}/students/{studentId}/plans/workout`: `{ title, updatedAt, days: [{ id, dayLabel, focus, exercises: [...] }] }`
  - `coaches/{coachId}/students/{studentId}/plans/nutrition`: `{ updatedAt, targets, meals: [...], dailyCheckoffs }`
  - `coaches/{coachId}/students/{studentId}/plans/progress`: `{ baseline: { maxMph?, exitVelo?, popTimeSec?, quicknessScore?, powerTransferScore?, recordedAt }, metricHistory: [{ id, date, maxMph?, exitVelo?, popTimeSec?, powerTransferScore?, source }], currentGoal: { id, title, targetSummary, tierNumber, thresholds: [{ id, label, category, currentValue, targetValue, unit, completed, completedAt? }] }, completedGoals[] }`
  - `coaches/{coachId}/students/{studentId}/updates/{updateId}`: `{ authorUid, authorRole, authorName, message, category, linkedVideoId?, createdAt, readByStudent }`
  - `coaches/{coachId}/proReferences/{refId}`: `{ name, mode, handedness, videoUrl?, syncFrameSec, poseBlobUrl?, benchmarkMetrics, keyPoints[] }`
  - `coaches/{coachId}/dailyQuotes/{YYYY-MM-DD}`: `{ text, author, customByCoach, updatedAt }`
- **Cloud Functions v2 (`functions/`):**
  1. `provisionStudentAccount` (Callable): Verifies caller has `role === 'coach'` and active subscription/founder status; creates Firebase Auth user via Admin SDK with email + password; sets Custom Claims `{ role: 'student', coachId, studentId }`; initializes student doc + starter workout/nutrition docs.
  2. `sendDailyMotivationalQuotes` (Cloud Scheduler — runs hourly): Matches each opted-in student whose local clock is at their coach's morning send hour (default 7:30 AM), resolves the coach's custom quote for `YYYY-MM-DD` (or deterministic next quote from the 60+ quote bank), and sends an **FCM Web Push notification** (`notification: { title: "Morning Mindset — Coach [Name]", body: quoteText }`) straight to their phone lock screen via `firebase-messaging-sw.js` (pruning invalid tokens automatically).
  3. `createCoachCheckoutSession` & `createBillingPortalSession` (Callable): Creates Stripe Checkout / Customer Portal sessions for coaches subscribing to the platform.
  4. `stripeWebhook` (HTTPS): Verifies Stripe signature and updates `coaches/{coachId}.subscriptionStatus` + custom claims in real time.
- **Firestore & Storage Security Rules:**
  - Enforced strictly via verified Custom Claims (`request.auth.token.role`, `request.auth.token.coachId`, `request.auth.token.studentId`).
  - Coaches can read/write only within their own `coaches/{coachId}` namespace (and write gated on active subscription/founder status).
  - Students can read only their own `students/{studentId}` subtree + their coach's `dailyQuotes`/`proReferences`, and can write only to their own bio/push-token fields, workout/nutrition check-offs, uploaded videos, and update replies.
  - Zero cross-coach or cross-student visibility.

---

## 6. Left to the Builder

- Exact Three.js anatomical mesh geometry, Fresnel GLSL shader tuning, and One-Euro landmark smoothing constants.
- Compressed pose-frame JSON quantization format stored in Cloud Storage / IndexedDB.
- Vite PWA manifest, `firebase-messaging-sw.js` push notification click-routing, and iOS "Add to Home Screen" push guidance banner.
- Automated unit tests for Hitting, Pitching, and Catching biomechanics calculations, data service adapters, and Cloud Function handlers.
