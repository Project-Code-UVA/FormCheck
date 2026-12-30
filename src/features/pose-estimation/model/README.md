# Pose Landmarker Lite model

`pose_landmarker_lite.task` is an unmodified copy of Google's MediaPipe
BlazePose GHUM model, committed so that the app can serve it itself.

- Source: <https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task>
- Size: 5,777,746 bytes
- SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`
- License: Apache License 2.0, per the
  [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf)

The model card states limits that apply to FormCheck: it tracks one person, the
head must be visible, people farther than about 4 m are out of scope, depth is
not metrically accurate, and it is not intended for life-critical decisions.

The production build verifies the SHA-256 in `vite.config.ts`. To replace the
model, update the file, that hash, and this page together.
