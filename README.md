# FormCheck

FormCheck is a privacy-first exercise form analysis application. The initial
product direction is a squat MVP, with pose estimation and video processing
intended to run in the browser.

This repository currently contains the TypeScript/React application, a homepage,
a squat analysis page with camera setup guidance, a live camera preview,
in-browser pose tracking with a skeleton overlay, and live side-view squat
descriptions: estimated knee and hip angles, position, and approximate depth.
It does **not** judge squat form, count repetitions, or give coaching.

## Pages

- `/` — homepage and exercise selection
- `/analysis/squat` — live side-view squat analysis

Unknown paths redirect to `/`.

## What the squat analysis reports

| Value | Meaning |
| --- | --- |
| Knee and hip angle | Estimated 2D angles; 180° is straight |
| Side analyzed | The side of your body the values come from |
| Position | Standing, partially lowered, or lowered, from the knee angle |
| Relative depth | Hip above, about level with, or below the knee, once lowered |

These are approximate descriptions of one instant as the camera sees it. They
are not a judgment of squat correctness, competition depth, or safety, and they
are not clinical measurements. They are only meaningful from a true side view,
and **the app cannot tell whether you are side-on**: from other angles it still
shows numbers, which will be wrong. See
[Squat analysis](docs/architecture.md#squat-analysis) for thresholds and
methods.

## Camera and privacy

The camera is requested only when you choose **Start analysis**, using the
browser's default camera and no microphone. Video and pose data are processed on
your device: they are not recorded, uploaded, or stored. Stopping or leaving the
page releases the camera. Browsers allow camera access only over HTTPS or on
`localhost`.

Pose tracking uses Google's MediaPipe Tasks Vision, which **sends usage metrics
to Google** and offers no setting to turn this off. Start analysis stays
unavailable until you tick an unchecked consent box, and nothing from MediaPipe
is loaded before then. Consent is not stored, so it is asked for on every visit,
and it cannot be changed while a session is running. With version 1.5.0, we
observed small requests (under 250 bytes each) to
`https://odml.pa.googleapis.com/v1/log` when tracking runs and stops, and about
every 60 seconds. Their contents were the SDK version, task type and running
mode, frame counts, and timing figures, with no image or landmark data. As with
any request, Google also receives the IP address, browser user agent, and the
site's address.

MediaPipe's privacy notice makes app developers responsible for obtaining
informed consent for these metrics as required by applicable law. The consent
box is not by itself a guarantee of compliance: review it before releasing to
users, and re-check network behavior whenever the SDK is upgraded. See the
[MediaPipe privacy notice](https://goo.gle/mediapipe-privacy) and
[Google Privacy Policy](https://policies.google.com/privacy).

Pose tracking needs `requestVideoFrameCallback` (for example, Firefox 132 or
later). Other browsers show a message and do not load MediaPipe.

## Getting started

Requirements: npm and Node.js 22.22.2 or later in 22.x, 24.15.0 or later in
24.x, or 26 or later. Node 23 and 25 are not supported.

```sh
npm ci
npm run dev
```

The development server prints a local URL. Available checks and scripts:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

`npm run lint` checks the code with ESLint (configured in `eslint.config.js`)
and fails on warnings as well as errors.

## Project structure

- `src/app/` — routing, shared layout, pages (`src/app/pages/`), and composition
- `src/contracts/` — shared, provider-neutral pose and analysis interfaces
- `src/features/` — feature modules, added when implementation exists:
  video capture, pose estimation, pose overlay, exercise analysis, and feedback
  presentation
- `src/test/` — shared test setup
- `docs/architecture.md` — module boundaries and current non-goals
- `docs/development-tasks.md` — issue-ready task drafts with acceptance criteria

See the architecture guide before adding pose-provider or exercise-specific
behavior.

## Deployment requirements

No hosting provider has been chosen. The host must serve the app over HTTPS,
which browsers require for camera access. FormCheck is a single-page app with
client-side routing, so the host must serve `index.html` for paths that do not
match a file. Otherwise, opening or refreshing `/analysis/squat` returns a 404.
The Vite development and preview servers already do this. The app also assumes
it is served from the domain root.

The build includes about 20 MB of pose-tracking assets (WebAssembly and model),
downloaded when tracking first starts. Serve `.wasm` files as
`application/wasm`. A content security policy, if added, must allow WebAssembly
and the MediaPipe metrics endpoint above.

## Third-party components

MediaPipe Tasks Vision (pinned in `package.json`) and the Pose Landmarker Lite
model are both Apache 2.0 and served by the app itself. The production build
copies their license and notice files to `dist/licenses/`. See the
[model details](src/features/pose-estimation/model/README.md).

## Dependency lockfile setup

The checkout includes `package-lock.json` for reproducible installs. Use `npm ci`
to install dependencies from the lockfile; use `npm install` when intentionally
changing dependencies, then review the package and lockfile changes together.

```sh
npm ci
```
