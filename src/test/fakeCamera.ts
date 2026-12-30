import { vi } from "vitest";

export function createFakeStream() {
  const track = Object.assign(new EventTarget(), {
    stop: vi.fn(),
    muted: false,
  });
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, track };
}

export function createDeferredStream() {
  let resolve!: (stream: MediaStream) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<MediaStream>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

/** jsdom has no media devices. Undo with `removeMediaDevices`. */
export function installMediaDevices() {
  const getUserMedia =
    vi.fn<(constraints: MediaStreamConstraints) => Promise<MediaStream>>();
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  return getUserMedia;
}

export function removeMediaDevices() {
  Reflect.deleteProperty(navigator, "mediaDevices");
}
