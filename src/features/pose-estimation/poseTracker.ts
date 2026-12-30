import type {
  PoseDetectionResult,
  PoseEstimator,
} from "../../contracts/pose";

export type PoseTrackingState =
  | { status: "loading" }
  /** `result` is null until a frame has been analyzed, or while hidden. */
  | { status: "running"; result: PoseDetectionResult | null }
  /** The video stopped providing usable frames. Tracking resumes with them. */
  | { status: "interrupted" }
  | {
      status: "error";
      reason:
        | "unsupported"
        | "load-failed"
        | "load-timeout"
        | "inference-failed";
    };

// About 15 per second. Just under 1000 / 15 so that a 30 fps camera, whose
// frame times jitter, is sampled every second frame instead of every third.
const MIN_INTERVAL_MS = 60;

// Far longer than the gap between frames from a slow camera, or a slow
// inference, yet short enough that a frozen picture is not described for long.
const FRAME_TIMEOUT_MS = 2000;

// The first load downloads about 20 MB, so this allows for a slow connection.
const LOAD_TIMEOUT_MS = 60_000;

type FailureReason = Extract<PoseTrackingState, { status: "error" }>["reason"];

/**
 * Runs pose estimation on new video frames until the returned function is
 * called. `loading` is the state before the first `onState` call.
 */
export function startPoseTracking(
  video: HTMLVideoElement,
  track: MediaStreamTrack | undefined,
  loadEstimator: () => Promise<PoseEstimator>,
  onState: (state: PoseTrackingState) => void,
): () => void {
  const startedAt = performance.now();
  let stopped = false;
  let estimator: PoseEstimator | null = null;
  let frameHandle: number | undefined;
  let frameTimer: ReturnType<typeof setTimeout> | undefined;
  let loadTimer: ReturnType<typeof setTimeout> | undefined;
  let lastTimestampMs = -Infinity;
  let result: PoseDetectionResult | null = null;
  let hasSeenFrame = false;
  let interrupted = false;
  // Advances whenever inferences already running become outdated.
  let period = 0;

  function publish(next: PoseDetectionResult | null) {
    result = next;
    onState({ status: "running", result });
  }

  function interrupt() {
    if (stopped || interrupted) return;
    interrupted = true;
    period += 1;
    clearTimeout(frameTimer);
    result = null;
    onState({ status: "interrupted" });
  }

  /** (Re)starts the wait for the next usable frame. */
  function expectFrame() {
    clearTimeout(frameTimer);
    // No frames are presented to a hidden document.
    if (!document.hidden) {
      frameTimer = setTimeout(interrupt, FRAME_TIMEOUT_MS);
    }
  }

  function hasSize() {
    return video.videoWidth > 0 && video.videoHeight > 0;
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      period += 1;
      clearTimeout(frameTimer);
      if (result) publish(null);
    } else if (!interrupted) {
      expectFrame();
    }
  }

  // Before the first frame, the timeout alone covers a picture that is absent.
  function handleStall() {
    if (hasSeenFrame) interrupt();
  }

  function handleResize() {
    if (!hasSize()) handleStall();
  }

  const listeners: [EventTarget | undefined, string, () => void][] = [
    [document, "visibilitychange", handleVisibilityChange],
    [video, "waiting", handleStall],
    [video, "stalled", handleStall],
    [video, "pause", handleStall],
    [video, "resize", handleResize],
    // A muted track may still present blank frames; `muted` is checked too.
    [track, "mute", interrupt],
  ];

  function stop() {
    if (stopped) return;
    stopped = true;
    if (frameHandle !== undefined) video.cancelVideoFrameCallback(frameHandle);
    clearTimeout(frameTimer);
    clearTimeout(loadTimer);
    for (const [target, type, listener] of listeners) {
      target?.removeEventListener(type, listener);
    }
    // Nothing useful can be done if releasing a broken estimator fails.
    estimator?.dispose().catch(() => {});
  }

  function fail(reason: FailureReason) {
    if (stopped) return;
    stop();
    onState({ status: "error", reason });
  }

  // The next frame is requested only after inference settles, so calls cannot
  // overlap, and each callback is for a frame not seen before.
  function requestFrame() {
    frameHandle = video.requestVideoFrameCallback(handleFrame);
  }

  async function analyze(now: number) {
    hasSeenFrame = true;
    interrupted = false;
    expectFrame();

    const timestampMs = now - startedAt;
    if (timestampMs - lastTimestampMs < MIN_INTERVAL_MS) return;
    lastTimestampMs = timestampMs;
    const startedIn = period;
    try {
      const next = await estimator!.estimate({
        source: video,
        imageSize: { width: video.videoWidth, height: video.videoHeight },
        timestampMs,
      });
      if (stopped || period !== startedIn) return;
      publish(next);
      // A long synchronous inference must not count as missing frames.
      expectFrame();
    } catch (error) {
      // An outdated inference says nothing about tracking now.
      if (stopped || period !== startedIn) return;
      console.error("Pose estimation failed.", error);
      fail("inference-failed");
    }
  }

  async function handleFrame(now: number) {
    if (!document.hidden) {
      if (!hasSize()) handleStall();
      else if (!track?.muted) await analyze(now);
    }
    if (!stopped) requestFrame();
  }

  async function run() {
    // Checked first so that nothing is loaded where tracking cannot run.
    if (typeof video.requestVideoFrameCallback !== "function") {
      return fail("unsupported");
    }
    // A load cannot be aborted. Giving up disposes of the estimator, so that it
    // releases whatever it eventually loads.
    loadTimer = setTimeout(() => fail("load-timeout"), LOAD_TIMEOUT_MS);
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
    clearTimeout(loadTimer);
    for (const [target, type, listener] of listeners) {
      target?.addEventListener(type, listener);
    }
    publish(null);
    if (track?.muted) interrupt();
    else expectFrame();
    requestFrame();
  }

  void run();
  return stop;
}
