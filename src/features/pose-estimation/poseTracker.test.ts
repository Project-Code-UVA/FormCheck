import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PoseDetectionResult, PoseEstimator } from "../../contracts/pose";
import { installVideoFrames } from "../../test/fakeVideoFrames";
import { startPoseTracking, type PoseTrackingState } from "./poseTracker";

let frames: ReturnType<typeof installVideoFrames>;

beforeEach(() => {
  frames = installVideoFrames();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  frames.uninstall();
  vi.restoreAllMocks();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

const noPose = (timestampMs: number): PoseDetectionResult => ({
  status: "no-pose-detected",
  timestampMs,
});

function createFakeEstimator() {
  return {
    initialize: vi.fn<PoseEstimator["initialize"]>(async () => {}),
    estimate: vi.fn<PoseEstimator["estimate"]>(async ({ timestampMs }) =>
      noPose(timestampMs),
    ),
    dispose: vi.fn<PoseEstimator["dispose"]>(async () => {}),
  };
}

async function track(estimator = createFakeEstimator()) {
  const states: PoseTrackingState[] = [];
  const stop = startPoseTracking(
    document.createElement("video"),
    async () => estimator,
    (state) => states.push(state),
  );
  await settle();
  return { estimator, states, stop };
}

async function deliver(now?: number) {
  frames.deliver(now);
  await settle();
}

describe("startPoseTracking", () => {
  it("waits for the video to report its dimensions", async () => {
    frames.width.mockReturnValue(0);
    const { estimator } = await track();

    await deliver();
    expect(estimator.estimate).not.toHaveBeenCalled();

    frames.width.mockReturnValue(640);
    await deliver();
    expect(estimator.estimate).toHaveBeenCalledWith(
      expect.objectContaining({ imageSize: { width: 640, height: 480 } }),
    );
  });

  it("samples a 30 fps feed about 15 times a second, in order", async () => {
    const { estimator } = await track();
    const start = performance.now();

    for (let frame = 0; frame < 30; frame += 1) {
      await deliver(start + frame * (1000 / 30));
    }

    const timestamps = estimator.estimate.mock.calls.map(
      ([input]) => input.timestampMs,
    );
    expect(timestamps).toHaveLength(15);
    expect(
      timestamps.every((time, i) => i === 0 || time > timestamps[i - 1]),
    ).toBe(true);
  });

  it("never starts an inference while another is running", async () => {
    const estimator = createFakeEstimator();
    let finish = () => {};
    estimator.estimate.mockImplementation(
      ({ timestampMs }) =>
        new Promise((resolve) => {
          finish = () => resolve(noPose(timestampMs));
        }),
    );
    await track(estimator);

    await deliver();
    await deliver();
    expect(estimator.estimate).toHaveBeenCalledTimes(1);
    expect(frames.waiting).toBe(0);

    finish();
    await settle();
    await deliver();
    expect(estimator.estimate).toHaveBeenCalledTimes(2);
  });

  it("pauses while the document is hidden and drops the old result", async () => {
    const { estimator, states } = await track();
    await deliver();

    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await deliver();

    expect(estimator.estimate).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toEqual({ status: "running", result: null });

    hidden.mockReturnValue(false);
    await deliver();
    expect(estimator.estimate).toHaveBeenCalledTimes(2);
  });

  it("stops and releases the estimator when inference fails", async () => {
    const estimator = createFakeEstimator();
    estimator.estimate.mockRejectedValue(new Error("boom"));
    const { states } = await track(estimator);

    await deliver();

    expect(states.at(-1)).toEqual({
      status: "error",
      reason: "inference-failed",
    });
    expect(estimator.dispose).toHaveBeenCalled();
    expect(frames.waiting).toBe(0);
  });

  it("ignores a result that arrives after stopping", async () => {
    const estimator = createFakeEstimator();
    let finish = () => {};
    estimator.estimate.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(noPose(0));
        }),
    );
    const { states, stop } = await track(estimator);
    await deliver();
    const published = states.length;

    stop();
    finish();
    await settle();

    expect(states).toHaveLength(published);
    expect(frames.waiting).toBe(0);
  });

  it("releases an estimator that is still loading when stopped", async () => {
    const estimator = createFakeEstimator();
    let finishLoading = () => {};
    const onState = vi.fn();
    const stop = startPoseTracking(
      document.createElement("video"),
      () =>
        new Promise((resolve) => {
          finishLoading = () => resolve(estimator);
        }),
      onState,
    );

    stop();
    finishLoading();
    await settle();

    expect(estimator.dispose).toHaveBeenCalled();
    expect(estimator.initialize).not.toHaveBeenCalled();
    expect(onState).not.toHaveBeenCalled();
  });
});
