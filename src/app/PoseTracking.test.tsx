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
import { bentPose, standingPose } from "../test/squatPoses";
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

describe("joint angle readout", () => {
  // The provider's index for each part's left landmark; right is one higher.
  const indexes = { shoulder: 11, hip: 23, knee: 25, ankle: 27 };

  type Pose = typeof bentPose;

  /** A provider result where only the given sides are visible. */
  function providerPose(sides: { left?: Pose; right?: Pose }) {
    const body = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
      visibility: 0,
    }));
    for (const side of ["left", "right"] as const) {
      const pose = sides[side];
      if (!pose) continue;
      for (const part of Object.keys(indexes) as (keyof Pose)[]) {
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

  const readout = () => [
    reading("Knee angle"),
    reading("Hip angle"),
    reading("Side analyzed"),
  ];

  const nothing = ["Unavailable", "Unavailable", "Unavailable"];

  async function see(sides: { left?: Pose; right?: Pose }) {
    sdk.detectForVideo.mockReturnValue(providerPose(sides));
    await nextFrame();
  }

  it("shows the latest angles in whole degrees", async () => {
    renderAndConsent();
    expect(readout()).toEqual(nothing);
    await startTracking();

    await see({ left: bentPose });
    expect(readout()).toEqual(["90°", "135°", "Your left"]);

    fireEvent.click(skeletonToggle());
    await see({ left: standingPose });
    expect(readout()).toEqual(["180°", "180°", "Your left"]);
  });

  it("does not announce the changing numbers", () => {
    renderSquatPage();

    expect(
      screen
        .getByText("Knee angle")
        .closest("[aria-live], [role=status], [role=alert]"),
    ).toBeNull();
  });

  it("keeps one side across frames until it cannot be measured", async () => {
    renderAndConsent();
    await startTracking();

    await see({ right: bentPose });
    expect(reading("Side analyzed")).toBe("Your right");

    await see({ left: standingPose, right: bentPose });
    expect(readout()).toEqual(["90°", "135°", "Your right"]);

    await see({ left: standingPose });
    expect(readout()).toEqual(["180°", "180°", "Your left"]);
  });

  it("forgets the side when the pose is lost", async () => {
    renderAndConsent();
    await startTracking();
    await see({ right: bentPose });

    sdk.detectForVideo.mockReturnValue(sdk.emptyResult);
    await nextFrame();
    expect(readout()).toEqual(nothing);

    await see({ left: standingPose, right: bentPose });
    expect(reading("Side analyzed")).toBe("Your left");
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
  ])("clears the angles when %s", async (_case, end) => {
    renderAndConsent();
    await startTracking();
    await see({ left: bentPose });

    await end();

    expect(readout()).toEqual(nothing);
  });
});
