import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ImageFrame } from "../../contracts/pose";
import * as sdk from "../../test/fakeMediaPipe";
import { createMediaPipePoseEstimator } from "./mediaPipePoseEstimator";

vi.mock("@mediapipe/tasks-vision", () => import("../../test/fakeMediaPipe"));

const frame: ImageFrame = {
  source: document.createElement("video"),
  imageSize: { width: 640, height: 480 },
  timestampMs: 125,
};

async function estimate(providerResult: unknown) {
  sdk.detectForVideo.mockReturnValue(providerResult);
  const estimator = createMediaPipePoseEstimator();
  await estimator.initialize();
  return estimator.estimate(frame);
}

/** Holds the next model load open until the returned function is called. */
function delayNextLoad() {
  let finish = () => {};
  sdk.PoseLandmarker.createFromOptions.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve(sdk.landmarker);
    }),
  );
  return () => finish();
}

beforeEach(sdk.resetFakeMediaPipe);

describe("createMediaPipePoseEstimator", () => {
  it("keeps image and world landmarks as distinct representations", async () => {
    const image = [
      { x: 0.1, y: 0.2, z: -0.3, visibility: 0.8, presence: 0.7 },
      { x: 0.4, y: 0.5, z: 0.6, visibility: 0.2, presence: 0.1 },
    ];
    const world = [
      { x: -0.1, y: -0.6, z: 0.05, visibility: 0.8, presence: 0.7 },
    ];

    const result = await estimate({
      landmarks: [image],
      worldLandmarks: [world],
    });

    expect(sdk.detectForVideo).toHaveBeenCalledWith(frame.source, 125);
    expect(result).toEqual({
      status: "detected",
      frame: {
        imageSize: { width: 640, height: 480 },
        timestampMs: 125,
        landmarks: [
          {
            name: "nose",
            x: 0.1,
            y: 0.2,
            z: -0.3,
            visibility: 0.8,
            confidence: 0.7,
          },
          {
            name: "left_eye_inner",
            x: 0.4,
            y: 0.5,
            z: 0.6,
            visibility: 0.2,
            confidence: 0.1,
          },
        ],
        worldLandmarks: [
          {
            name: "nose",
            xMeters: -0.1,
            yMeters: -0.6,
            zMeters: 0.05,
            visibility: 0.8,
            confidence: 0.7,
          },
        ],
      },
    });
  });

  it("names all 33 landmarks in the provider's order", async () => {
    const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));

    const result = await estimate({ landmarks: [points], worldLandmarks: [] });

    if (result.status !== "detected") throw new Error("expected a pose");
    const names = result.frame.landmarks.map((landmark) => landmark.name);
    expect(new Set(names).size).toBe(33);
    expect([names[11], names[24], names[26], names[28], names[32]]).toEqual([
      "left_shoulder",
      "right_hip",
      "right_knee",
      "right_ankle",
      "right_foot_index",
    ]);
  });

  it("does not invent scores or world landmarks", async () => {
    const result = await estimate({
      landmarks: [[{ x: 0.1, y: 0.2, z: 0.3 }]],
      worldLandmarks: [],
    });

    if (result.status !== "detected") throw new Error("expected a pose");
    expect(result.frame.landmarks).toStrictEqual([
      { name: "nose", x: 0.1, y: 0.2, z: 0.3 },
    ]);
    expect("worldLandmarks" in result.frame).toBe(false);
  });

  it("reports a frame without a person as no pose", async () => {
    await expect(estimate(sdk.emptyResult)).resolves.toEqual({
      status: "no-pose-detected",
      timestampMs: 125,
    });
  });

  it("releases the model on dispose and then refuses to estimate", async () => {
    const estimator = createMediaPipePoseEstimator();
    await estimator.initialize();

    await estimator.dispose();

    expect(sdk.close).toHaveBeenCalledTimes(1);
    await expect(estimator.estimate(frame)).rejects.toThrow(/not ready/);
  });

  it("releases a model that finishes loading after dispose", async () => {
    const finishLoading = delayNextLoad();
    const estimator = createMediaPipePoseEstimator();
    const initialized = estimator.initialize();
    await vi.waitFor(() =>
      expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalled(),
    );

    await estimator.dispose();
    finishLoading();
    await initialized;

    expect(sdk.close).toHaveBeenCalledTimes(1);
  });

  it("does not load for an estimator disposed while waiting", async () => {
    const finishLoading = delayNextLoad();
    const first = createMediaPipePoseEstimator().initialize();
    const waiting = createMediaPipePoseEstimator();
    const second = waiting.initialize();

    await waiting.dispose();
    finishLoading();
    await Promise.all([first, second]);

    expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(1);
  });

  it("still loads after an earlier load failed", async () => {
    sdk.PoseLandmarker.createFromOptions.mockRejectedValueOnce(
      new Error("404"),
    );
    const failed = createMediaPipePoseEstimator().initialize();
    const next = createMediaPipePoseEstimator().initialize();

    await expect(failed).rejects.toThrow("404");
    await expect(next).resolves.toBeUndefined();
    expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(2);
  });
});
