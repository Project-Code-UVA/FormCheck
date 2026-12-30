import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDeferredStream,
  createFakeStream,
  installMediaDevices,
  removeMediaDevices,
} from "../test/fakeCamera";
import { App } from "./App";

// Pose tracking is covered separately; here the model never finishes loading.
vi.mock("@mediapipe/tasks-vision", () => ({
  PoseLandmarker: { createFromOptions: () => new Promise(() => {}) },
}));

let getUserMedia: ReturnType<typeof installMediaDevices>;

beforeEach(() => {
  getUserMedia = installMediaDevices();
});

afterEach(removeMediaDevices);

function renderSquatPage() {
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={["/analysis/squat"]}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  );
  // Camera capture is only available after the metrics consent.
  fireEvent.click(screen.getByRole("checkbox"));
  return view;
}

const button = (name: string) => screen.getByRole("button", { name });

const isUnavailable = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true";

const preview = () =>
  screen.queryByLabelText<HTMLVideoElement>("Live camera preview");

const cameraStatus = () => screen.getByRole("status").textContent;

// Async so that the camera request settles inside act().
const click = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element);
  });

describe("camera capture", () => {
  it("does not request the camera until the user starts", () => {
    renderSquatPage();

    expect(getUserMedia).not.toHaveBeenCalled();
    expect(cameraStatus()).toMatch(/camera is off/i);
    expect(isUnavailable("Start analysis")).toBe(false);
    expect(isUnavailable("Stop analysis")).toBe(true);
  });

  it("requests video only, then shows the live preview", async () => {
    const pending = createDeferredStream();
    getUserMedia.mockReturnValue(pending.promise);
    const { stream } = createFakeStream();
    renderSquatPage();

    await click(button("Start analysis"));

    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(cameraStatus()).toMatch(/starting the camera/i);
    expect(preview()).toBeNull();
    expect(isUnavailable("Start analysis")).toBe(true);
    expect(isUnavailable("Stop analysis")).toBe(false);

    await act(async () => pending.resolve(stream));

    expect(preview()?.srcObject).toBe(stream);
    expect(cameraStatus()).toMatch(/camera is on/i);
  });

  it("ignores repeated start attempts", async () => {
    const pending = createDeferredStream();
    getUserMedia.mockReturnValue(pending.promise);
    renderSquatPage();

    await click(button("Start analysis"));
    await click(button("Start analysis"));
    await act(async () => pending.resolve(createFakeStream().stream));
    await click(button("Start analysis"));

    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("releases the camera on stop and can start again", async () => {
    const first = createFakeStream();
    const second = createFakeStream();
    getUserMedia
      .mockResolvedValueOnce(first.stream)
      .mockResolvedValueOnce(second.stream);
    renderSquatPage();

    await click(button("Start analysis"));
    await click(button("Stop analysis"));

    expect(first.track.stop).toHaveBeenCalled();
    expect(preview()).toBeNull();
    expect(cameraStatus()).toMatch(/camera is off/i);

    await click(button("Start analysis"));

    expect(preview()?.srcObject).toBe(second.stream);
    expect(second.track.stop).not.toHaveBeenCalled();
  });

  it.each([
    ["NotAllowedError", /access was blocked/i],
    ["NotFoundError", /no camera was found/i],
  ])("explains %s and allows a retry", async (errorName, message) => {
    const { stream } = createFakeStream();
    getUserMedia
      .mockRejectedValueOnce(new DOMException("failed", errorName))
      .mockResolvedValueOnce(stream);
    renderSquatPage();

    await click(button("Start analysis"));

    expect(cameraStatus()).toMatch(message);
    expect(preview()).toBeNull();

    await click(button("Try again"));

    expect(preview()?.srcObject).toBe(stream);
  });

  it("keeps the error when the unavailable Stop button is clicked", async () => {
    getUserMedia.mockRejectedValue(
      new DOMException("failed", "NotAllowedError"),
    );
    renderSquatPage();
    await click(button("Start analysis"));

    await click(button("Stop analysis"));

    expect(cameraStatus()).toMatch(/access was blocked/i);
    expect(button("Try again")).toBeTruthy();
  });

  it("reports a camera that stops unexpectedly", async () => {
    const { stream, track } = createFakeStream();
    getUserMedia.mockResolvedValue(stream);
    renderSquatPage();
    await click(button("Start analysis"));

    act(() => {
      track.dispatchEvent(new Event("ended"));
    });

    expect(cameraStatus()).toMatch(/stopped unexpectedly/i);
    expect(preview()).toBeNull();
    expect(button("Try again")).toBeTruthy();
  });

  it("releases the camera when navigating away", async () => {
    const { stream, track } = createFakeStream();
    getUserMedia.mockResolvedValue(stream);
    renderSquatPage();
    await click(button("Start analysis"));

    await click(screen.getByRole("link", { name: "Back to home" }));

    expect(track.stop).toHaveBeenCalled();
  });

  it("releases the camera when the document is hidden away", async () => {
    const { stream, track } = createFakeStream();
    getUserMedia.mockResolvedValue(stream);
    renderSquatPage();
    await click(button("Start analysis"));

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });

    expect(track.stop).toHaveBeenCalled();
    expect(preview()).toBeNull();
  });

  it.each([
    ["stopping", () => button("Stop analysis")],
    ["navigating away", () => screen.getByRole("link", { name: "Back to home" })],
  ])(
    "releases a stream that arrives after %s",
    async (_action, getControl) => {
      const pending = createDeferredStream();
      getUserMedia.mockReturnValue(pending.promise);
      const { stream, track } = createFakeStream();
      renderSquatPage();
      await click(button("Start analysis"));

      await click(getControl());
      await act(async () => pending.resolve(stream));

      expect(track.stop).toHaveBeenCalled();
      expect(preview()).toBeNull();
    },
  );
});
