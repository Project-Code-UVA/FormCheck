import type {
  PoseDetectionResult,
  PoseEstimator,
} from "../../contracts/pose";

export type PoseTrackingState =
  | { status: "loading" }
  /** `result` is null until a frame has been analyzed, or while hidden. */
  | { status: "running"; result: PoseDetectionResult | null }
  | {
      status: "error";
      reason: "unsupported" | "load-failed" | "inference-failed";
    };

// About 15 per second. Just under 1000 / 15 so that a 30 fps camera, whose
// frame times jitter, is sampled every second frame instead of every third.
const MIN_INTERVAL_MS = 60;

/**
 * Runs pose estimation on new video frames until the returned function is
 * called. `loading` is the state before the first `onState` call.
 */
export function startPoseTracking(
  video: HTMLVideoElement,
  loadEstimator: () => Promise<PoseEstimator>,
  onState: (state: PoseTrackingState) => void,
): () => void {
  const startedAt = performance.now();
  let stopped = false;
  let estimator: PoseEstimator | null = null;
  let frameHandle: number | undefined;
  let lastTimestampMs = -Infinity;
  let result: PoseDetectionResult | null = null;

  function publish(next: PoseDetectionResult | null) {
    result = next;
    onState({ status: "running", result });
  }

  function handleVisibilityChange() {
    if (document.hidden && result) publish(null);
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    if (frameHandle !== undefined) video.cancelVideoFrameCallback(frameHandle);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    // Nothing useful can be done if releasing a broken estimator fails.
    estimator?.dispose().catch(() => {});
  }

  function fail(reason: "unsupported" | "load-failed" | "inference-failed") {
    if (stopped) return;
    stop();
    onState({ status: "error", reason });
  }

  // The next frame is requested only after inference settles, so calls cannot
  // overlap, and each callback is for a frame not seen before.
  function requestFrame() {
    frameHandle = video.requestVideoFrameCallback(handleFrame);
  }

  async function handleFrame(now: number) {
    const timestampMs = now - startedAt;
    if (
      !document.hidden &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      timestampMs - lastTimestampMs >= MIN_INTERVAL_MS
    ) {
      lastTimestampMs = timestampMs;
      try {
        const next = await estimator!.estimate({
          source: video,
          imageSize: { width: video.videoWidth, height: video.videoHeight },
          timestampMs,
        });
        if (!stopped && !document.hidden) publish(next);
      } catch (error) {
        console.error("Pose estimation failed.", error);
        fail("inference-failed");
      }
    }
    if (!stopped) requestFrame();
  }

  async function run() {
    // Checked first so that nothing is loaded where tracking cannot run.
    if (typeof video.requestVideoFrameCallback !== "function") {
      return fail("unsupported");
    }
    try {
      const loaded = await loadEstimator();
      if (stopped) return await loaded.dispose();
      estimator = loaded;
      await loaded.initialize();
    } catch (error) {
      console.error("The pose estimator could not be loaded.", error);
      return fail("load-failed");
    }
    if (stopped) return;
    document.addEventListener("visibilitychange", handleVisibilityChange);
    publish(null);
    requestFrame();
  }

  void run();
  return stop;
}
