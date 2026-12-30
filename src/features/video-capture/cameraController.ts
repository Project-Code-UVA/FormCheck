export type CameraFailureReason =
  | "unsupported"
  | "permission-denied"
  | "no-camera"
  | "camera-unreadable"
  | "interrupted"
  | "unknown";

export type CameraState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "active"; stream: MediaStream }
  | { status: "error"; reason: CameraFailureReason };

export interface CameraController {
  getState(): CameraState;
  subscribe(listener: () => void): () => void;
  start(): Promise<void>;
  stop(): void;
}

function toFailureReason(error: unknown): CameraFailureReason {
  switch ((error as { name?: unknown } | null)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "permission-denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-camera";
    case "NotReadableError":
    case "AbortError":
      return "camera-unreadable";
    default:
      return "unknown";
  }
}

function releaseStream(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

export function createCameraController(): CameraController {
  let state: CameraState = { status: "idle" };
  // False once stopped, even while the browser is still asking for permission.
  let wanted = false;
  let requestPending = false;
  const listeners = new Set<() => void>();

  function setState(next: CameraState) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  function stop() {
    wanted = false;
    if (state.status === "active") releaseStream(state.stream);
    if (state.status !== "idle") setState({ status: "idle" });
  }

  function activate(stream: MediaStream) {
    // Fires when a device is unplugged or access is revoked, not on stop().
    stream.getVideoTracks().forEach((track) => {
      track.addEventListener("ended", () => {
        if (state.status !== "active" || state.stream !== stream) return;
        wanted = false;
        releaseStream(stream);
        setState({ status: "error", reason: "interrupted" });
      });
    });
    setState({ status: "active", stream });
  }

  async function start() {
    if (state.status === "requesting" || state.status === "active") return;

    const mediaDevices = globalThis.navigator?.mediaDevices;
    if (!mediaDevices?.getUserMedia) {
      setState({ status: "error", reason: "unsupported" });
      return;
    }

    wanted = true;
    setState({ status: "requesting" });
    // A permission request cannot be aborted, so a restart reuses it.
    if (requestPending) return;
    requestPending = true;

    try {
      const stream = await mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      if (wanted) activate(stream);
      else releaseStream(stream);
    } catch (error) {
      if (wanted) {
        wanted = false;
        setState({ status: "error", reason: toFailureReason(error) });
      }
    } finally {
      requestPending = false;
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start,
    stop,
  };
}
