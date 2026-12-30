import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createDeferredStream,
  createFakeStream,
  installMediaDevices,
  removeMediaDevices,
} from "../../test/fakeCamera";
import {
  createCameraController,
  type CameraFailureReason,
} from "./cameraController";

let getUserMedia: ReturnType<typeof installMediaDevices>;

beforeEach(() => {
  getUserMedia = installMediaDevices();
});

afterEach(removeMediaDevices);

describe("createCameraController", () => {
  it.each<[string, CameraFailureReason]>([
    ["NotAllowedError", "permission-denied"],
    ["SecurityError", "permission-denied"],
    ["NotFoundError", "no-camera"],
    ["OverconstrainedError", "no-camera"],
    ["NotReadableError", "camera-unreadable"],
    ["AbortError", "camera-unreadable"],
    ["TypeError", "unknown"],
  ])("reports %s as %s", async (name, reason) => {
    getUserMedia.mockRejectedValue(new DOMException("failed", name));
    const controller = createCameraController();

    await controller.start();

    expect(controller.getState()).toEqual({ status: "error", reason });
  });

  it("reports a browser without the camera API as unsupported", async () => {
    removeMediaDevices();
    const controller = createCameraController();

    await controller.start();

    expect(controller.getState()).toEqual({
      status: "error",
      reason: "unsupported",
    });
  });

  it("reuses a pending request when restarted before it settles", async () => {
    const pending = createDeferredStream();
    getUserMedia.mockReturnValue(pending.promise);
    const controller = createCameraController();
    const { stream, track } = createFakeStream();

    const first = controller.start();
    controller.stop();
    await controller.start();

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(controller.getState()).toEqual({ status: "requesting" });

    pending.resolve(stream);
    await first;

    expect(controller.getState()).toEqual({ status: "active", stream });
    expect(track.stop).not.toHaveBeenCalled();
  });

  it("stays idle when a cancelled request is later rejected", async () => {
    const pending = createDeferredStream();
    getUserMedia.mockReturnValue(pending.promise);
    const controller = createCameraController();

    const started = controller.start();
    controller.stop();
    pending.reject(new DOMException("denied", "NotAllowedError"));
    await started;

    expect(controller.getState()).toEqual({ status: "idle" });
  });
});
