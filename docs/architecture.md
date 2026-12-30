# Architecture and boundaries

## Current state

The repository is a React/TypeScript UI with a homepage (`/`) and a squat
analysis page (`/analysis/squat`) that shows camera setup guidance, a live
camera preview, pose tracking status, a skeleton overlay, and estimated knee and
hip angles. There are no squat rules, form feedback, backend, authentication, or
server-side persistence/inference. `ExerciseAnalyzer` in `src/contracts/` has no
implementation yet. Processing is intended to remain in the browser.

## Intended boundaries

```text
src/app/                         routing, composition, and application state
src/app/pages/                   one component per route
src/contracts/                   shared provider-neutral types
src/features/video-capture/      browser media input
src/features/pose-estimation/    browser ML runtime adapter
src/features/pose-overlay/       skeleton drawing over the video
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

## Pose estimation

- `mediaPipePoseEstimator.ts` implements `PoseEstimator` and is the only module
  that imports the MediaPipe SDK. It runs the Lite model on the CPU in video mode
  for a single person. It is imported on demand, so the SDK loads only after the
  user starts analysis. Estimators are single-use. The SDK forbids concurrent
  model creation, so loads take turns; a cancelled estimator that has not begun
  loading never does.
- `poseTracker.ts` (framework-free, contract only) creates an estimator, runs it
  on new video frames at about 15 per second using
  `requestVideoFrameCallback`, never overlaps calls, pauses while the document
  is hidden, and disposes of the estimator on stop or failure. Without that
  browser API it reports `unsupported` and loads nothing.
- `usePoseTracking` ties tracking to the active camera stream and exposes
  loading, running (with the latest `PoseDetectionResult`), and error states.
  Results from an earlier stream are never returned.
- Inference is synchronous on the main thread. Measure before adding a Web
  Worker.
- The model is committed under `model/` and the WebAssembly files come from the
  pinned npm package; both are served by the app.

## Pose overlay

- `skeleton.ts` (pure TypeScript) picks the body connections, drops unreliable
  landmarks, and maps the rest into the video content area of an
  `object-fit: contain` box. `drawPose.ts` draws them; `PoseOverlay` is the React
  canvas.
- It consumes `PoseFrame` only, so it does not depend on the pose provider or
  the exercise.
- A landmark is drawn only if it lies inside the source image and every score it
  reports (`visibility`, `confidence`) is at least 0.5. A missing score does not
  count against it.
- The canvas must cover the video element exactly. It redraws when a new result
  arrives or it is resized, at the screen's pixel ratio; there is no animation
  loop. The skeleton therefore trails fast movement by up to one inference
  interval plus inference time.
- Mirroring is not applied. If the preview is ever mirrored, mirror the video
  and canvas together.
- Colors carry no judgment about form.

## Joint angles

- `exercise-analysis/geometry/` holds exercise-independent math. Normalized
  points are scaled by the source width and height first, then the included
  angle is `atan2(|cross|, dot)`, from 0 to 180 degrees. Coincident or
  non-finite points and invalid image sizes give no angle.
- `exercise-analysis/squat/squatAngles.ts` picks the landmarks: knee is
  hip–knee–ankle and hip is shoulder–hip–knee, both from one anatomical side.
- A landmark must pass the same reliability rule as the skeleton overlay
  (`pose-estimation/landmarkReliability.ts`). Each angle is unavailable on its
  own if its landmarks fail.
- Side choice, in order: the side that yields more angles; else the previous
  side; else (first frame) the side whose weakest reported score is higher; else
  the left. The previous side is forgotten when the pose is lost or analysis
  stops.
- Nothing is smoothed, and no value outlives its frame. Numbers are rounded only
  for display and are not announced by screen readers.
- `useSquatAngles` (in `src/app/`) carries the side between frames, and
  `feedback/AngleReadout` displays the values.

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
  a calibrated probability. `visibility`, when supplied, is the separate
  likelihood that the landmark is not occluded. Omit either if the provider does
  not report it.
- `worldLandmarks`, when supplied, are estimated 3D positions in metres from the
  midpoint of the hips: `xMeters` right in the image, `yMeters` down, `zMeters`
  farther from the camera. Their type is separate from image landmarks on
  purpose. They are model estimates, not measurements.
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
- The MediaPipe SDK's own usage metrics are the only accepted third-party
  traffic. They are disclosed, and the user must consent before MediaPipe loads
  (see the README). Do not add analytics.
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
