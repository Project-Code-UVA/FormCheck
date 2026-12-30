import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PoseDetectionResult, PoseEstimator } from "../../contracts/pose";
import { createFakeStream } from "../../test/fakeCamera";
import { installVideoFrames } from "../../test/fakeVideoFrames";
import { startPoseTracking, type PoseTrackingState } from "./poseTracker";

let frames: ReturnType<typeof installVideoFrames>;

beforeEach(() => {
  vi.useFakeTimers();
  frames = installVideoFrames();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  frames.uninstall();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const settle = () => vi.advanceTimersByTimeAsync(0);
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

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

interface FakeSource {
  video: HTMLVideoElement;
  track: MediaStreamTrack;
}

async function track(estimator = createFakeEstimator(), source?: FakeSource) {
  const video = source?.video ?? document.createElement("video");
  const states: PoseTrackingState[] = [];
  const stop = startPoseTracking(
    video,
    source?.track,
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

  it("discards an inference started before the document was hidden", async () => {
    const estimator = createFakeEstimator();
    let finish = () => {};
    estimator.estimate.mockImplementation(
      ({ timestampMs }) =>
        new Promise((resolve) => {
          finish = () => resolve(noPose(timestampMs));
        }),
    );
    const { states } = await track(estimator);
    await deliver();

    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    finish();
    await settle();

    expect(states.at(-1)).toEqual({ status: "running", result: null });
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
      undefined,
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

describe("startPoseTracking with a stalled load", () => {
  async function stall(estimator = createFakeEstimator()) {
    let finishLoading = () => {};
    estimator.initialize.mockReturnValue(
      new Promise((resolve) => {
        finishLoading = () => resolve();
      }),
    );
    const tracked = await track(estimator);
    return { ...tracked, finishLoading };
  }

  it("gives up after 60 seconds and disposes of the estimator", async () => {
    const { estimator, states, finishLoading } = await stall();

    await advance(59_999);
    expect(states).toEqual([]);
    await advance(1);
    expect(states).toEqual([{ status: "error", reason: "load-timeout" }]);
    expect(estimator.dispose).toHaveBeenCalled();

    finishLoading();
    await settle();

    expect(states).toHaveLength(1);
    expect(frames.waiting).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("also covers loading the provider itself", async () => {
    const onState = vi.fn();
    startPoseTracking(
      document.createElement("video"),
      undefined,
      () => new Promise(() => {}),
      onState,
    );

    await advance(60_000);

    expect(onState).toHaveBeenCalledWith({
      status: "error",
      reason: "load-timeout",
    });
  });

  it("drops the load timeout when stopped or loaded", async () => {
    const stopped = await stall();
    stopped.stop();
    expect(vi.getTimerCount()).toBe(0);

    const loaded = await track();
    await advance(60_000);
    expect(loaded.states).not.toContainEqual(
      expect.objectContaining({ status: "error" }),
    );
  });
});

describe("startPoseTracking with an interrupted video", () => {
  function createSource() {
    return {
      video: document.createElement("video"),
      track: createFakeStream().track as unknown as MediaStreamTrack,
    };
  }

  it("discards a pending inference and never starts a second one", async () => {
    const estimator = createFakeEstimator();
    const finishers: (() => void)[] = [];
    estimator.estimate.mockImplementation(
      ({ timestampMs }) =>
        new Promise((resolve) => {
          finishers.push(() => resolve(noPose(timestampMs)));
        }),
    );
    const { states } = await track(estimator);
    await deliver();

    await advance(2000);
    await deliver();
    expect(states.at(-1)).toEqual({ status: "interrupted" });
    expect(estimator.estimate).toHaveBeenCalledTimes(1);

    finishers[0]();
    await settle();
    expect(states.at(-1)).toEqual({ status: "interrupted" });

    await deliver();
    finishers[1]();
    await settle();
    expect(states.at(-1)).toMatchObject({
      status: "running",
      result: { status: "no-pose-detected" },
    });
  });

  /** An estimator whose inferences settle only when the test says so. */
  function createDeferredEstimator() {
    const estimator = createFakeEstimator();
    const pending: { resolve: () => void; reject: () => void }[] = [];
    estimator.estimate.mockImplementation(
      ({ timestampMs }) =>
        new Promise((resolve, reject) => {
          pending.push({
            resolve: () => resolve(noPose(timestampMs)),
            reject: () => reject(new Error("boom")),
          });
        }),
    );
    return { estimator, pending };
  }

  function setHidden(hidden: boolean) {
    vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
    document.dispatchEvent(new Event("visibilitychange"));
  }

  type Source = ReturnType<typeof createSource>;

  it.each<[string, (source: Source) => unknown]>([
    ["the frame timeout", () => advance(2000)],
    ["a muted track", ({ track }) => track.dispatchEvent(new Event("mute"))],
    [
      "a waiting video",
      ({ video }) => video.dispatchEvent(new Event("waiting")),
    ],
    [
      "the document being hidden",
      () => {
        setHidden(true);
        setHidden(false);
      },
    ],
  ])(
    "ignores an inference that fails after %s, and recovers",
    async (_case, interrupt) => {
      const { estimator, pending } = createDeferredEstimator();
      const source = createSource();
      const { states } = await track(estimator, source);
      await deliver();

      await interrupt(source);
      pending[0].reject();
      await settle();

      expect(states).not.toContainEqual(
        expect.objectContaining({ status: "error" }),
      );
      expect(console.error).not.toHaveBeenCalled();
      expect(estimator.dispose).not.toHaveBeenCalled();

      await deliver();
      pending[1].resolve();
      await settle();

      expect(states.at(-1)).toMatchObject({
        status: "running",
        result: { status: "no-pose-detected" },
      });
    },
  );

  it("still reports a failure of an inference started after recovering", async () => {
    const { estimator, pending } = createDeferredEstimator();
    const { states } = await track(estimator);
    await deliver();
    await advance(2000);
    pending[0].reject();
    await settle();

    await deliver();
    pending[1].reject();
    await settle();

    expect(states.at(-1)).toEqual({
      status: "error",
      reason: "inference-failed",
    });
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(estimator.dispose).toHaveBeenCalled();
  });

  it("ignores an inference that fails after stopping", async () => {
    const { estimator, pending } = createDeferredEstimator();
    const { states, stop } = await track(estimator);
    await deliver();
    const published = states.length;

    stop();
    pending[0].reject();
    await settle();

    expect(states).toHaveLength(published);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("does not time out while the document is hidden", async () => {
    const { states } = await track();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));

    await advance(10_000);
    expect(states.at(-1)).toEqual({ status: "running", result: null });

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await advance(2000);
    expect(states.at(-1)).toEqual({ status: "interrupted" });
  });

  it("leaves no timers or listeners after stopping", async () => {
    const source = createSource();
    const spies = [source.video, source.track, document].map((target) => ({
      added: vi.spyOn(target, "addEventListener"),
      removed: vi.spyOn(target, "removeEventListener"),
    }));
    const { states, stop } = await track(createFakeEstimator(), source);
    await deliver();

    stop();
    const published = states.length;
    source.track.dispatchEvent(new Event("mute"));
    source.video.dispatchEvent(new Event("waiting"));
    await advance(10_000);

    expect(states).toHaveLength(published);
    expect(vi.getTimerCount()).toBe(0);
    expect(frames.waiting).toBe(0);
    for (const { added, removed } of spies) {
      expect(added).toHaveBeenCalled();
      for (const [type, listener] of added.mock.calls) {
        expect(removed).toHaveBeenCalledWith(type, listener);
      }
    }
  });

  it("starts interrupted when the track is already muted", async () => {
    const source = createSource();
    Object.assign(source.track, { muted: true });

    const { estimator, states } = await track(createFakeEstimator(), source);
    await deliver();

    expect(states.at(-1)).toEqual({ status: "interrupted" });
    expect(estimator.estimate).not.toHaveBeenCalled();
  });
});
