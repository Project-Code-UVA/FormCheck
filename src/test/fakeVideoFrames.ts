import { vi } from "vitest";

/** jsdom has no video frames. Call `uninstall` after each test. */
export function installVideoFrames() {
  const prototype = HTMLVideoElement.prototype;
  const waiting = new Map<number, VideoFrameRequestCallback>();
  let handle = 0;
  let clock = 0;

  Object.defineProperties(prototype, {
    requestVideoFrameCallback: {
      configurable: true,
      value: (callback: VideoFrameRequestCallback) => {
        waiting.set((handle += 1), callback);
        return handle;
      },
    },
    cancelVideoFrameCallback: {
      configurable: true,
      value: (id: number) => waiting.delete(id),
    },
  });
  const width = vi.spyOn(prototype, "videoWidth", "get").mockReturnValue(640);
  const height = vi.spyOn(prototype, "videoHeight", "get").mockReturnValue(480);

  return {
    width,
    height,
    /** How many callbacks are waiting for a frame. */
    get waiting() {
      return waiting.size;
    },
    /** Presents one new frame, by default 100 ms after the previous one. */
    deliver(now = (clock = Math.max(clock + 100, performance.now()))) {
      const callbacks = [...waiting.values()];
      waiting.clear();
      callbacks.forEach((callback) =>
        callback(now, {} as VideoFrameCallbackMetadata),
      );
    },
    uninstall() {
      Reflect.deleteProperty(prototype, "requestVideoFrameCallback");
      Reflect.deleteProperty(prototype, "cancelVideoFrameCallback");
      width.mockRestore();
      height.mockRestore();
    },
  };
}
