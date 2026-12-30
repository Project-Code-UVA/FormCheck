# Architecture and boundaries

## Current state

The repository is a React/TypeScript UI with a homepage (`/`) and a squat
analysis page (`/analysis/squat`) that shows camera setup guidance, a live
camera preview, and a results placeholder. There is no pose-estimation
implementation, joint-angle calculations, squat rules, backend, authentication,
or server-side persistence/inference. The interfaces in `src/contracts/` define
integration seams only; they do not perform analysis. Processing is intended to
remain in the browser.

## Intended boundaries

```text
src/app/                         routing, composition, and application state
src/app/pages/                   one component per route
src/contracts/                   shared provider-neutral types
src/features/video-capture/      browser media input
src/features/pose-estimation/    browser ML runtime adapter
src/features/exercise-analysis/  exercise-specific pure TypeScript rules
src/features/feedback/            accessible result presentation
```

- These feature paths are responsibility boundaries, not developer ownership
  areas. Add a feature directory only with its first real implementation files;
  do not add empty placeholders. Keep task branches and PRs focused so six
  developers can collaborate in the same feature area without permanent
  developer-specific boundaries.
- **Video capture** will acquire browser media only after an explicit user
  action and provide image frames to orchestration. It must never upload raw
  video or persist it beyond the active capture session.
- **Pose estimation** will implement `PoseEstimator` with a browser ML provider
  behind an adapter. The provider SDK must not leak into the app, contracts, or
  exercise rules.
- **Exercise analysis** will implement `ExerciseAnalyzer`, accepting
  `PoseDetectionResult` and returning `ExerciseAnalysisResult`. Keep rules pure
  TypeScript and exercise-specific; `no-pose-detected` must remain explicit.
- **Feedback presentation** renders typed findings and unavailable states; it
  does not duplicate pose logic or exercise rules.
- **Application orchestration (`src/app/`)** coordinates the selected exercise,
  capture, estimator lifecycle, results, and UI state without owning provider or
  exercise-specific algorithms.
- **Routing** uses React Router. Routes are declared in `src/app/App.tsx` inside
  the shared `AppLayout`; pages live in `src/app/pages/` and set their document
  title with `usePageTitle`. Unknown paths redirect to `/`.

## Camera lifecycle

- `createCameraController` (framework-free) owns the media stream and its
  states: idle, requesting, active, and error. `useCamera` exposes it to React
  and releases the camera on unmount and `pagehide`.
- Orchestration passes a `videoRef` to `CameraPreview`. While the state is
  active, that element is the frame source for consumers such as a pose
  estimator. Its `videoWidth` and `videoHeight` are zero until the first
  metadata loads, so consumers must wait for them.
- A browser permission request cannot be aborted. Only one is kept outstanding
  per controller, and a stream that arrives after stop or unmount is released
  immediately.
- The preview is not mirrored and is never cropped or stretched. It can be
  letterboxed, so overlays must align to the video content, not the element box.

## Pose and geometry conventions

- Landmark names use the shared lowercase `snake_case` `PoseLandmarkName`
  vocabulary. Provider adapters map provider names to these canonical names.
- `x` and `y` are normalized to the original source image dimensions, with
  origin at top-left, `x` increasing right, and `y` increasing down. `ImageSize`
  travels with each pose frame; do not normalize against a stretched display.
- `z` is relative depth in source-image width units, with positive values
  farther from the camera. It is estimated, not metric. Adapters must convert
  provider conventions to this shared convention.
- `confidence`, when supplied, is landmark-presence confidence in `[0, 1]`, not
  a calibrated probability. Omit it if the provider cannot provide a meaningful
  value.
- `timestampMs` is monotonic elapsed time in milliseconds from the media
  stream's start, not wall-clock time. The estimator preserves the input
  `ImageFrame` timestamp in its result.
- Before calculating pixel-space joint angles, scale normalized `x` by image
  width and `y` by image height. This avoids distortion when the source image is
  not square. Do not mix frames with different source dimensions without
  accounting for their dimensions.

## Analysis growth

The current result describes an analysis outcome and findings; it does not
implement repetitions or aggregate a workout. When repetition-level behavior is
specified, add a typed repetition summary as an additive result/session field
with stable identifiers, time bounds, and per-repetition findings. Keep
frame-level findings distinguishable from repetition and session summaries;
do not add speculative repetition types before their rules and UX are defined.

## Data and privacy principles

- Keep video processing, ML inference, and exercise analysis client-side.
- Do not request camera permission until the user starts capture.
- Prefer passing pose frames and feedback through the application over retaining
  raw video.
- Make missing or insufficient pose data explicit; do not report it as a
  successful analysis.
- The initial exercise identifier is `squat`. Add other exercise modules
  without coupling them to the pose provider.

## Quality checks

`npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` run
locally and in `.github/workflows/ci.yml`. CI uses read-only `contents`
permission and runs on pushes and pull requests targeting `main`; it does not
alter branch protection or required status-check settings. A committed npm
lockfile is required for `npm ci`.
