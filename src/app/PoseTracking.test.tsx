import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createFakeStream,
  installMediaDevices,
  removeMediaDevices,
} from "../test/fakeCamera";
import { installFakeCanvas } from "../test/fakeCanvas";
import * as sdk from "../test/fakeMediaPipe";
import { installVideoFrames } from "../test/fakeVideoFrames";
import { bentPose, poseWithAngles, standingPose } from "../test/squatPoses";
import { App } from "./App";

vi.mock("@mediapipe/tasks-vision", () => import("../test/fakeMediaPipe"));

let frames: ReturnType<typeof installVideoFrames>;
let canvas: ReturnType<typeof installFakeCanvas>;
let camera: ReturnType<typeof createFakeStream>;

beforeEach(() => {
  sdk.resetFakeMediaPipe();
  sdk.detectForVideo.mockReturnValue(sdk.poseResult);
  frames = installVideoFrames();
  canvas = installFakeCanvas();
  camera = createFakeStream();
  installMediaDevices().mockImplementation(async () => camera.stream);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  // Unmount first: stopping tracking still uses the fake frame methods.
  cleanup();
  removeMediaDevices();
  frames.uninstall();
  canvas.uninstall();
  vi.restoreAllMocks();
});

function renderSquatPage() {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={["/analysis/squat"]}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  );
}

const consent = () =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: /i agree/i });

const skeletonToggle = () =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: "Show skeleton" });

const overlay = () => document.querySelector("canvas");

const startUnavailable = () =>
  screen
    .getByRole("button", { name: "Start analysis" })
    .getAttribute("aria-disabled") === "true";

const status = () => screen.getByRole("status").textContent;

const waitForStatus = (pattern: RegExp) =>
  waitFor(() => expect(status()).toMatch(pattern));

const click = (name: string) =>
  act(async () => {
    fireEvent.click(
      screen.queryByRole("button", { name }) ??
        screen.getByRole("link", { name }),
    );
  });

const nextFrame = () => act(async () => frames.deliver());

async function startTracking() {
  await click("Start analysis");
  await waitForStatus(/looking for a pose/i);
}

function renderAndConsent() {
  renderSquatPage();
  fireEvent.click(consent());
}

/** Holds model loading open until the returned function is called. */
function delayModel() {
  let finish = () => {};
  sdk.PoseLandmarker.createFromOptions.mockReturnValue(
    new Promise((resolve) => {
      finish = () => resolve(sdk.landmarker);
    }),
  );
  return () => act(async () => finish());
}

const modelRequested = () =>
  waitFor(() =>
    expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalled(),
  );

describe("pose tracking", () => {
  it("requires consent before the camera or MediaPipe can start", async () => {
    const getUserMedia = vi.spyOn(navigator.mediaDevices, "getUserMedia");
    renderSquatPage();

    expect(consent().checked).toBe(false);
    expect(startUnavailable()).toBe(true);
    expect(screen.getByText(/frame counts, and timing/i)).toBeTruthy();
    await click("Start analysis");
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(sdk.PoseLandmarker.createFromOptions).not.toHaveBeenCalled();

    fireEvent.click(consent());
    expect(startUnavailable()).toBe(false);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("locks consent while running and allows withdrawal after", async () => {
    renderAndConsent();
    await startTracking();
    expect(consent().disabled).toBe(true);

    await click("Stop analysis");
    fireEvent.click(consent());

    expect(startUnavailable()).toBe(true);
  });

  it("shows loading, then whether a pose is detected", async () => {
    const finishLoading = delayModel();
    renderAndConsent();

    await click("Start analysis");
    expect(status()).toMatch(/loading the pose model/i);

    await modelRequested();
    await finishLoading();
    await waitForStatus(/looking for a pose/i);

    await nextFrame();
    expect(status()).toMatch(/\. pose detected/i);

    sdk.detectForVideo.mockReturnValue(sdk.emptyResult);
    await nextFrame();
    expect(status()).toMatch(/no pose detected/i);
  });

  it("clears results on stop and starts afresh", async () => {
    renderAndConsent();
    await startTracking();
    await nextFrame();

    await click("Stop analysis");

    expect(status()).toMatch(/camera is off/i);
    expect(status()).not.toMatch(/pose/i);
    expect(sdk.close).toHaveBeenCalledTimes(1);
    expect(frames.waiting).toBe(0);

    camera = createFakeStream();
    const finishLoading = delayModel();
    await click("Start analysis");

    expect(status()).toMatch(/loading the pose model/i);
    await finishLoading();
    await waitForStatus(/looking for a pose/i);
    expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(2);
  });

  it("releases the model and camera when navigating away", async () => {
    renderAndConsent();
    await startTracking();

    await click("Back to home");

    expect(sdk.close).toHaveBeenCalledTimes(1);
    expect(camera.track.stop).toHaveBeenCalled();
    expect(frames.waiting).toBe(0);
  });

  it.each(["Stop analysis", "Back to home"])(
    "releases a model that loads after %s",
    async (control) => {
      const finishLoading = delayModel();
      renderAndConsent();
      await click("Start analysis");
      await modelRequested();

      await click(control);
      await finishLoading();

      expect(sdk.close).toHaveBeenCalledTimes(1);
      expect(frames.waiting).toBe(0);
    },
  );

  it("waits for a cancelled load before loading again", async () => {
    const finishFirstLoad = delayModel();
    renderAndConsent();
    await click("Start analysis");
    await modelRequested();

    await click("Stop analysis");
    camera = createFakeStream();
    sdk.PoseLandmarker.createFromOptions.mockResolvedValue(sdk.landmarker);
    await click("Start analysis");

    // Let the second session get as far as it can while the first is loading.
    await act(() => vi.dynamicImportSettled());
    expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(1);
    expect(status()).toMatch(/loading the pose model/i);

    await finishFirstLoad();
    await waitForStatus(/looking for a pose/i);
    expect(sdk.PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(2);
    expect(sdk.close).toHaveBeenCalledTimes(1);
  });

  it("reports an unsupported browser without loading MediaPipe", async () => {
    Reflect.deleteProperty(
      HTMLVideoElement.prototype,
      "requestVideoFrameCallback",
    );
    renderAndConsent();

    await click("Start analysis");

    expect(status()).toMatch(/does not support pose tracking/i);
    await act(() => vi.dynamicImportSettled());
    expect(sdk.PoseLandmarker.createFromOptions).not.toHaveBeenCalled();
  });

  it("reports a model that cannot be loaded and keeps the camera on", async () => {
    sdk.PoseLandmarker.createFromOptions.mockRejectedValue(new Error("404"));
    renderAndConsent();

    await click("Start analysis");

    await waitForStatus(/camera is on\. pose tracking could not be loaded/i);
    expect(camera.track.stop).not.toHaveBeenCalled();
  });

  it("reports an inference failure and releases the model", async () => {
    sdk.detectForVideo.mockImplementation(() => {
      throw new Error("graph error");
    });
    renderAndConsent();
    await startTracking();

    await nextFrame();

    expect(status()).toMatch(/pose tracking failed/i);
    expect(sdk.close).toHaveBeenCalledTimes(1);
  });
});

describe("a model load that stalls", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  const loads = () => sdk.PoseLandmarker.createFromOptions.mock.calls.length;

  async function startAndStall() {
    const finishLoading = delayModel();
    renderAndConsent();
    await click("Start analysis");
    await modelRequested();
    await advance(60_000);
    return finishLoading;
  }

  async function restart() {
    await click("Stop analysis");
    camera = createFakeStream();
    await click("Start analysis");
  }

  it("is reported, with the camera still on, and closed if it arrives", async () => {
    const finishLoading = await startAndStall();

    expect(status()).toMatch(/camera is on/i);
    expect(status()).toMatch(/taking too long.*reload the page/i);
    expect(camera.track.stop).not.toHaveBeenCalled();

    await finishLoading();

    expect(sdk.close).toHaveBeenCalledTimes(1);
    expect(status()).toMatch(/reload the page/i);
    expect(frames.waiting).toBe(0);
  });

  it("is never loaded over while it is unresolved", async () => {
    const finishLoading = await startAndStall();

    await restart();
    await advance(60_000);

    expect(loads()).toBe(1);
    expect(status()).toMatch(/reload the page/i);
    // Settle it: later loads queue behind it.
    await finishLoading();
    await act(() => vi.dynamicImportSettled());
    expect(loads()).toBe(1);
    expect(sdk.close).toHaveBeenCalledTimes(1);
  });

  it("lets a waiting session track once it finishes", async () => {
    const finishLoading = await startAndStall();
    await restart();

    sdk.PoseLandmarker.createFromOptions.mockResolvedValue(sdk.landmarker);
    await finishLoading();
    await waitForStatus(/looking for a pose/i);

    expect(loads()).toBe(2);
    expect(sdk.close).toHaveBeenCalledTimes(1);
  });

  it("does not interfere with a load that is merely slow", async () => {
    const finishLoading = delayModel();
    renderAndConsent();
    await click("Start analysis");
    await modelRequested();

    await advance(55_000);
    expect(status()).toMatch(/loading the pose model/i);
    await finishLoading();
    await waitForStatus(/looking for a pose/i);
    await nextFrame();
    await advance(10_000);

    expect(status()).not.toMatch(/too long/i);
  });
});

describe("repeated sessions", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("leave no models, timers, frame callbacks, or listeners behind", async () => {
    renderAndConsent();

    for (let session = 1; session <= 3; session += 1) {
      camera = createFakeStream();
      const added = vi.spyOn(camera.track, "addEventListener");
      const removed = vi.spyOn(camera.track, "removeEventListener");
      await startTracking();
      await nextFrame();

      await click("Stop analysis");

      expect(sdk.close).toHaveBeenCalledTimes(session);
      expect(frames.waiting).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      const muteListener = added.mock.calls.find(([type]) => type === "mute");
      expect(removed).toHaveBeenCalledWith(...muteListener!);
    }
  });
});

describe("skeleton overlay", () => {
  const boneCount = 18;

  it("draws a detected pose and clears it when the pose is lost", async () => {
    renderAndConsent();
    await startTracking();
    expect(skeletonToggle().checked).toBe(true);
    expect(canvas.lines).toHaveLength(0);

    await nextFrame();
    expect(canvas.lines).toHaveLength(boneCount);

    sdk.detectForVideo.mockReturnValue(sdk.emptyResult);
    await nextFrame();
    expect(canvas.lines).toHaveLength(0);
    expect(canvas.dots).toHaveLength(0);
  });

  it("can be hidden without stopping pose estimation", async () => {
    renderAndConsent();
    await startTracking();
    await nextFrame();

    fireEvent.click(skeletonToggle());
    expect(overlay()).toBeNull();
    canvas.erase();
    await nextFrame();
    expect(sdk.detectForVideo).toHaveBeenCalledTimes(2);
    expect(status()).toMatch(/\. pose detected/i);
    expect(sdk.close).not.toHaveBeenCalled();
    expect(canvas.lines).toHaveLength(0);

    fireEvent.click(skeletonToggle());
    expect(canvas.lines).toHaveLength(boneCount);
  });

  it("clears the drawing when inference fails", async () => {
    renderAndConsent();
    await startTracking();
    await nextFrame();

    sdk.detectForVideo.mockImplementation(() => {
      throw new Error("graph error");
    });
    await nextFrame();

    expect(canvas.lines).toHaveLength(0);
    expect(canvas.dots).toHaveLength(0);
  });

  it("is removed on stop and starts the next session empty", async () => {
    renderAndConsent();
    await startTracking();
    await nextFrame();

    await click("Stop analysis");
    expect(overlay()).toBeNull();
    expect(canvas.observing).toBe(0);

    camera = createFakeStream();
    await click("Start analysis");
    expect(overlay()).toBeTruthy();
    expect(canvas.lines).toHaveLength(0);
    await waitForStatus(/looking for a pose/i);
    expect(canvas.lines).toHaveLength(0);
  });
});

describe("squat analysis", () => {
  // The provider's index for each part's left landmark; right is one higher.
  const indexes = { shoulder: 11, hip: 23, knee: 25, ankle: 27 };

  type Pose = typeof bentPose;
  type Part = keyof Pose;

  /** A provider result where only the given sides and parts are visible. */
  function providerPose(
    sides: { left?: Pose; right?: Pose },
    hidden: Part[] = [],
  ) {
    const body = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
      visibility: 0,
    }));
    for (const side of ["left", "right"] as const) {
      const pose = sides[side];
      if (!pose) continue;
      for (const part of Object.keys(indexes) as Part[]) {
        if (hidden.includes(part)) continue;
        const [x, y] = pose[part];
        body[indexes[part] + (side === "right" ? 1 : 0)] = {
          x: x / 640,
          y: y / 480,
          z: 0,
          visibility: 0.9,
        };
      }
    }
    return { landmarks: [body], worldLandmarks: [] };
  }

  const reading = (label: string) =>
    screen.getByText(label).nextElementSibling!.textContent;

  const readout = () =>
    [
      "Knee angle",
      "Hip angle",
      "Side analyzed",
      "Position",
      "Relative depth",
    ].map(reading);

  const nothing = Array<string>(5).fill("Unavailable");

  const liveRegion = () => document.querySelector(".squat-feedback")!;

  const feedback = () =>
    [...liveRegion().children].map((child) => child.textContent);

  async function see(
    sides: { left?: Pose; right?: Pose },
    hidden: Part[] = [],
  ) {
    sdk.detectForVideo.mockReturnValue(providerPose(sides, hidden));
    await nextFrame();
  }

  async function track() {
    renderAndConsent();
    await startTracking();
  }

  it("shows matching angles, position, depth, and descriptions", async () => {
    renderAndConsent();
    expect(readout()).toEqual(nothing);
    expect(feedback()).toEqual([]);
    await startTracking();

    await see({ left: bentPose });
    expect(readout()).toEqual([
      "90°",
      "135°",
      "Your left",
      "Lowered",
      "Hip about level",
    ]);
    expect(feedback()).toEqual([
      "Lowered squat position detected.",
      "Hip is approximately level with knee.",
    ]);

    fireEvent.click(skeletonToggle());
    await see({ left: standingPose });
    expect(readout()).toEqual([
      "180°",
      "180°",
      "Your left",
      "Standing",
      "When lowered",
    ]);
    expect(feedback()).toEqual(["Standing position detected."]);
  });

  it("works for a subject facing the other way", async () => {
    await track();

    await see({ right: poseWithAngles(130, 45, "left") });
    expect(reading("Position")).toBe("Partially lowered");

    await see({ right: poseWithAngles(75, -20, "left") });
    expect(reading("Relative depth")).toBe("Hip below knee");
  });

  it("announces descriptions only, and only when they change", async () => {
    await track();
    await see({ left: poseWithAngles(130, 45) });

    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) =>
      changes.push(...records),
    );
    observer.observe(liveRegion(), {
      childList: true,
      characterData: true,
      subtree: true,
    });
    await see({ left: poseWithAngles(134, 47) });
    observer.disconnect();

    expect(reading("Knee angle")).toBe("134°");
    expect(changes).toHaveLength(0);
    expect(liveRegion().getAttribute("aria-live")).toBe("polite");
    expect(
      screen
        .getByText("Knee angle")
        .closest("[aria-live], [role=status], [role=alert]"),
    ).toBeNull();
  });

  it("distinguishes no pose from unreliable landmarks", async () => {
    await track();

    await see({});
    expect(feedback()).toEqual([
      "Tracking is unreliable. Adjust your position or lighting.",
    ]);
    expect(readout()).toEqual(nothing);

    sdk.detectForVideo.mockReturnValue(sdk.emptyResult);
    await nextFrame();
    expect(feedback()).toEqual(["Move into the camera frame."]);
    expect(readout()).toEqual(nothing);
  });

  it("keeps what can still be measured", async () => {
    await track();

    await see({ left: bentPose }, ["ankle"]);

    expect(readout()).toEqual([
      "Unavailable",
      "135°",
      "Your left",
      "Unavailable",
      "Hip about level",
    ]);
    expect(feedback()[0]).toMatch(/keep your hip, knee, and ankle/i);
  });

  it("holds a position through jitter until the pose is lost", async () => {
    await track();
    await see({ left: poseWithAngles(95, 20) });

    await see({ left: poseWithAngles(102, 25) });
    expect(reading("Position")).toBe("Lowered");

    sdk.detectForVideo.mockReturnValue(sdk.emptyResult);
    await nextFrame();
    await see({ left: poseWithAngles(102, 25) });
    expect(reading("Position")).toBe("Partially lowered");
  });

  it("keeps one side across frames until it cannot be measured", async () => {
    await track();

    await see({ right: bentPose });
    expect(reading("Side analyzed")).toBe("Your right");

    await see({ left: standingPose, right: bentPose });
    expect(reading("Side analyzed")).toBe("Your right");
    expect(reading("Position")).toBe("Lowered");

    await see({ left: standingPose });
    expect(reading("Side analyzed")).toBe("Your left");
    expect(reading("Position")).toBe("Standing");
  });

  it("restarts classification after unreliable tracking, on the same side", async () => {
    await track();
    await see({ right: poseWithAngles(95, 20) });

    await see({});
    await see({
      left: poseWithAngles(102, 25),
      right: poseWithAngles(102, 25),
    });

    expect(reading("Side analyzed")).toBe("Your right");
    expect(reading("Position")).toBe("Partially lowered");
  });

  it("forgets the side when the pose is lost", async () => {
    await track();
    await see({ right: bentPose });

    sdk.detectForVideo.mockReturnValue(sdk.emptyResult);
    await nextFrame();
    await see({ left: standingPose, right: bentPose });

    expect(reading("Side analyzed")).toBe("Your left");
  });

  describe("when the video is interrupted", () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      cleanup();
      vi.useRealTimers();
    });

    const advance = (ms: number) =>
      act(() => vi.advanceTimersByTimeAsync(ms));

    const video = () => document.querySelector("video")!;

    function setMuted(muted: boolean) {
      camera.track.muted = muted;
      act(() => {
        camera.track.dispatchEvent(new Event(muted ? "mute" : "unmute"));
      });
    }

    const fire = (type: string) =>
      act(() => {
        video().dispatchEvent(new Event(type));
      });

    function expectCleared() {
      expect(status()).toMatch(/waiting for video/i);
      expect(status()).not.toMatch(/pose/i);
      expect(readout()).toEqual(nothing);
      expect(feedback()).toEqual([]);
      expect(canvas.lines).toHaveLength(0);
      expect(canvas.dots).toHaveLength(0);
    }

    function expectTracking() {
      expect(status()).toMatch(/\. pose detected/i);
      expect(reading("Position")).toBe("Lowered");
      expect(canvas.lines.length).toBeGreaterThan(0);
    }

    it.each<[string, () => unknown, () => unknown]>([
      ["the camera is muted", () => setMuted(true), () => setMuted(false)],
      ["the video is waiting", () => fire("waiting"), () => {}],
      ["the video stalls", () => fire("stalled"), () => {}],
      ["the video pauses", () => fire("pause"), () => {}],
      ["frames stop arriving", () => advance(2000), () => {}],
      [
        "frames lose their size",
        async () => {
          frames.width.mockReturnValue(0);
          await nextFrame();
        },
        () => frames.width.mockReturnValue(640),
      ],
    ])(
      "clears everything when %s, and recovers with fresh frames",
      async (_case, interrupt, restore) => {
        await track();
        await see({ left: bentPose });
        expectTracking();

        await interrupt();
        expectCleared();

        await restore();
        await see({ left: bentPose });
        expectTracking();
      },
    );

    it("ignores frames from a muted camera", async () => {
      await track();
      await see({ left: bentPose });

      setMuted(true);
      await see({ left: bentPose });

      expectCleared();
      expect(sdk.detectForVideo).toHaveBeenCalledTimes(1);
    });

    it("reports a camera that never delivers a frame, then recovers", async () => {
      await track();

      await advance(2000);
      expectCleared();

      await see({ left: bentPose });
      expectTracking();
    });

    it("tolerates ordinary gaps between frames", async () => {
      await track();

      for (let frame = 0; frame < 5; frame += 1) {
        await see({ left: bentPose });
        await advance(1500);
        expectTracking();
      }
    });

    it("starts classification and side choice afresh afterwards", async () => {
      await track();
      await see({ right: poseWithAngles(95, 20) });

      await advance(2000);
      await see({
        left: poseWithAngles(102, 25),
        right: poseWithAngles(102, 25),
      });

      expect(reading("Side analyzed")).toBe("Your left");
      expect(reading("Position")).toBe("Partially lowered");
    });

    it("clears everything when the camera ends", async () => {
      await track();
      await see({ left: bentPose });

      act(() => {
        camera.track.dispatchEvent(new Event("ended"));
      });

      expect(status()).toMatch(/camera stopped unexpectedly/i);
      expect(readout()).toEqual(nothing);
      expect(overlay()).toBeNull();
      expect(sdk.close).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  it.each([
    ["analysis stops", () => click("Stop analysis")],
    [
      "inference fails",
      async () => {
        sdk.detectForVideo.mockImplementation(() => {
          throw new Error("graph error");
        });
        await nextFrame();
      },
    ],
  ])("clears all results when %s", async (_case, end) => {
    await track();
    await see({ left: bentPose });

    await end();

    expect(readout()).toEqual(nothing);
    expect(feedback()).toEqual([]);
  });
});
