# FormCheck

FormCheck is a privacy-first exercise form analysis application. The initial
product direction is a squat MVP, with pose estimation and video processing
intended to run in the browser.

This repository currently contains the TypeScript/React application scaffold
and provider-neutral pose and analysis contracts. It does **not** capture video,
run pose estimation, calculate joint angles, or evaluate squat form.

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

- `src/app/` — application shell and composition
- `src/contracts/` — shared, provider-neutral pose and analysis interfaces
- `src/features/` — feature modules, added when implementation exists:
  video capture, pose estimation, exercise analysis, and feedback presentation
- `src/test/` — shared test setup
- `docs/architecture.md` — module boundaries and current non-goals
- `docs/development-tasks.md` — issue-ready task drafts with acceptance criteria

See the architecture guide before adding pose-provider or exercise-specific
behavior.

## Dependency lockfile setup

The checkout includes `package-lock.json` for reproducible installs. Use `npm ci`
to install dependencies from the lockfile; use `npm install` when intentionally
changing dependencies, then review the package and lockfile changes together.

```sh
npm ci
```
