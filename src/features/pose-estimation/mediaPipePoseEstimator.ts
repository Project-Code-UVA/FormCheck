// The only module that may import the MediaPipe SDK.
import {
  PoseLandmarker,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import type {
  ImageFrame,
  PoseDetectionResult,
  PoseEstimator,
  PoseLandmarkName,
} from "../../contracts/pose";
import modelAssetPath from "./model/pose_landmarker_lite.task?url";

// In the provider's landmark index order.
const landmarkNames: readonly PoseLandmarkName[] = [
  "nose",
  "left_eye_inner",
  "left_eye",
  "left_eye_outer",
  "right_eye_inner",
  "right_eye",
  "right_eye_outer",
  "left_ear",
  "right_ear",
  "mouth_left",
  "mouth_right",
  "left_shoulder",
  "right_shoulder",
  "left_elbow",
  "right_elbow",
  "left_wrist",
  "right_wrist",
  "left_pinky",
  "right_pinky",
  "left_index",
  "right_index",
  "left_thumb",
  "right_thumb",
  "left_hip",
  "right_hip",
  "left_knee",
  "right_knee",
  "left_ankle",
  "right_ankle",
  "left_heel",
  "right_heel",
  "left_foot_index",
  "right_foot_index",
];

/** Keeps only the scores the provider actually reported. */
function scores(landmark: { visibility?: number; presence?: number }) {
  const { visibility, presence } = landmark;
  return {
    ...(visibility !== undefined && { visibility }),
    ...(presence !== undefined && { confidence: presence }),
  };
}

function toDetectionResult(
  result: PoseLandmarkerResult,
  { imageSize, timestampMs }: ImageFrame,
): PoseDetectionResult {
  const landmarks = result.landmarks[0];
  if (!landmarks?.length) return { status: "no-pose-detected", timestampMs };
  const worldLandmarks = result.worldLandmarks[0];

  return {
    status: "detected",
    frame: {
      imageSize,
      timestampMs,
      landmarks: landmarks.slice(0, landmarkNames.length).map((point, index) => ({
        name: landmarkNames[index],
        x: point.x,
        y: point.y,
        z: point.z,
        ...scores(point),
      })),
      ...(worldLandmarks?.length && {
        worldLandmarks: worldLandmarks
          .slice(0, landmarkNames.length)
          .map((point, index) => ({
            name: landmarkNames[index],
            xMeters: point.x,
            yMeters: point.y,
            zMeters: point.z,
            ...scores(point),
          })),
      }),
    },
  };
}

// The SDK forbids concurrent createFromOptions calls (its loader exchanges a
// global), and a cancelled load cannot be aborted, so loads take turns.
let previousLoad: Promise<unknown> = Promise.resolve();

/** A single-use estimator: create a new one after disposing. */
export function createMediaPipePoseEstimator(): PoseEstimator {
  let landmarker: PoseLandmarker | null = null;
  let disposed = false;

  async function load() {
    if (disposed) return;
    const created = await PoseLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath },
        runningMode: "VIDEO",
        numPoses: 1,
      },
    );
    if (disposed) created.close();
    else landmarker = created;
  }

  return {
    initialize() {
      const loading = previousLoad.then(load);
      previousLoad = loading.catch(() => {});
      return loading;
    },

    async estimate(frame) {
      if (!landmarker) throw new Error("The pose estimator is not ready.");
      const result = landmarker.detectForVideo(
        // Excludes only SVG images, which are never used as frames here.
        frame.source as TexImageSource,
        frame.timestampMs,
      );
      return toDetectionResult(result, frame);
    },

    async dispose() {
      disposed = true;
      const current = landmarker;
      landmarker = null;
      current?.close();
    },
  };
}
