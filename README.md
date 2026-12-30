# FormCheck

FormCheck is a privacy-first exercise form analysis application. The initial
product direction is a squat MVP, with pose estimation and video processing
intended to run in the browser.

This repository currently contains the TypeScript/React application, a homepage,
a squat analysis page with camera setup guidance and a live camera preview, and
provider-neutral pose and analysis contracts. It does **not** run pose
estimation, calculate joint angles, or evaluate squat form.

## Pages

- `/` — homepage and exercise selection
- `/analysis/squat` — side-view squat analysis page (camera preview only for
  now)

Unknown paths redirect to `/`.

## Camera and privacy

The camera is requested only when you choose **Start analysis**, using the
browser's default camera and no microphone. Video stays on your device: it is
not recorded, uploaded, or stored. Stopping or leaving the page releases the
camera. Browsers allow camera access only over HTTPS or on `localhost`.

## Getting started

Requirements: Node.js 22.22.2 or newer and npm.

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
  video capture, pose estimation, exercise analysis, and feedback presentation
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

## Dependency lockfile setup

The checkout includes `package-lock.json` for reproducible installs. Use `npm ci`
to install dependencies from the lockfile; use `npm install` when intentionally
changing dependencies, then review the package and lockfile changes together.

```sh
npm ci
```
