# Development task drafts

These are issue-ready drafts for later planning. They are not GitHub issues and
do not authorize work outside the current foundation scope.

## Add a browser-based pose estimator

**Status:** Implemented in `src/features/pose-estimation/` with MediaPipe Pose
Landmarker Lite.

**Goal:** Implement the `PoseEstimator` contract with a browser ML provider and
map provider output to the shared `src/contracts/pose.ts` types.

**Acceptance criteria**

- The ML runtime executes in the browser; no backend, upload, or server-side
  inference is introduced.
- The provider SDK is isolated behind an adapter and is not imported by app
  presentation or exercise-analysis modules.
- Valid output maps to canonical landmark names, source-image-normalized
  coordinates, source dimensions, confidence when meaningful, and the input
  stream-relative timestamp.
- Frames with no detected person produce `no-pose-detected` rather than an
  empty successful frame.
- Depth convention and coordinate normalization are covered by focused tests.
- `initialize` and `dispose` release model/runtime resources reliably.
- No video is uploaded or persisted.

## Define squat analysis rules

**Status:** Implemented: knee, hip, and thigh measurement, position and
relative-depth descriptions, tests, and documented limitations. Thresholds are
provisional and still need validation with people and cameras.

**Goal:** Implement the first exercise-specific analysis module over normalized
pose frames in `src/features/exercise-analysis/squat/`.

**Acceptance criteria**

- Squat rules consume the shared pose contract and do not depend on React or a
  provider SDK.
- Joint-angle calculations account for source image width and height when
  converting normalized points to pixel-space geometry.
- Missing required landmarks return an `unavailable` analysis result.
- Each supported feedback item has a stable code, severity, and user-facing
  message.
- Rule thresholds and known limitations are documented and tested with
  representative pose fixtures.
- No overall score is presented unless a separately reviewed scoring model is
  defined.

## Build user-controlled video capture

**Status:** Implemented in `src/features/video-capture/`, with camera and pose
resources released together and feedback cleared when the pose is lost.

**Goal:** Add browser video capture under
`src/features/video-capture/` and connect it through app orchestration.

**Acceptance criteria**

- Camera permission is requested only after an explicit user action.
- The user can see permission, loading, active, stopped, and failure states.
- Stopping or leaving the flow releases media tracks and provider resources.
- Raw video remains on-device, and this behavior is documented in the UI.
- The flow handles `no-pose-detected` without presenting stale feedback.

## Present actionable form feedback

**Status:** Descriptive feedback is presented from
`src/features/feedback/`. Actionable or corrective form feedback is not
implemented and needs validated rules first.

**Goal:** Render analysis results accessibly under
`src/features/feedback/`, without embedding exercise rules in components.

**Acceptance criteria**

- Complete and unavailable analysis states are visually distinct.
- Findings are announced appropriately to assistive technology without
  overwhelming repeated updates.
- Feedback uses the result's typed severity and message rather than
  reimplementing exercise rules in the UI.
- Layout and controls work at mobile and desktop sizes.

## Add repetition-level summaries

**Goal:** Extend analysis after repetition detection and UX requirements are
agreed, without conflating frame findings and repetition summaries.

**Acceptance criteria**

- Product rules define what begins and ends a repetition before implementation.
- Results distinguish frame-level, repetition-level, and optional session-level
  findings.
- Each repetition has a stable identifier and source-stream time bounds.
- No speculative repetition counting or squat thresholds are introduced before
  validation with representative fixtures.

## Maintain client-side CI

**Goal:** Keep static checks, tests, and production builds green for task PRs to
`main`.

**Acceptance criteria**

- `package-lock.json` is generated and committed using npm, and CI installs via
  `npm ci`.
- GitHub Actions runs lint, typecheck, tests, and build on branch pushes and
  PRs to `main`.
- Workflow permissions remain read-only and do not change repository protection
  or required-check settings.
