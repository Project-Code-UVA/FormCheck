import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PoseFrame } from "../../contracts/pose";
import { installFakeCanvas } from "../../test/fakeCanvas";
import { PoseOverlay } from "./PoseOverlay";

const frame: PoseFrame = {
  imageSize: { width: 640, height: 480 },
  timestampMs: 0,
  landmarks: [
    { name: "left_hip", x: 0, y: 0, z: 0 },
    { name: "left_knee", x: 1, y: 1, z: 0 },
  ],
};

let canvas: ReturnType<typeof installFakeCanvas>;

beforeEach(() => {
  canvas = installFakeCanvas({ width: 800, height: 450 });
  vi.stubGlobal("devicePixelRatio", 2);
});

afterEach(() => {
  cleanup();
  canvas.uninstall();
  vi.restoreAllMocks();
});

const element = () => document.querySelector("canvas")!;

describe("PoseOverlay", () => {
  it("draws at the screen's resolution, aligned to the video content", () => {
    render(<PoseOverlay frame={frame} />);

    expect([element().width, element().height]).toEqual([1600, 900]);
    expect(canvas.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
    expect(canvas.lines).toEqual([
      [
        [100, 0],
        [700, 450],
      ],
    ]);
    expect(canvas.dots).toHaveLength(2);
  });

  it("clears as soon as there is no pose", () => {
    const { rerender } = render(<PoseOverlay frame={frame} />);

    rerender(<PoseOverlay frame={null} />);

    expect(canvas.lines).toHaveLength(0);
    expect(canvas.dots).toHaveLength(0);
  });

  it("redraws the latest pose when resized", () => {
    render(<PoseOverlay frame={frame} />);

    canvas.resize({ width: 320, height: 400 });

    expect([element().width, element().height]).toEqual([640, 800]);
    expect(canvas.lines).toEqual([
      [
        [0, 80],
        [320, 320],
      ],
    ]);
  });

  it("stops observing its size when removed", () => {
    const { unmount } = render(<PoseOverlay frame={frame} />);
    expect(canvas.observing).toBe(1);

    unmount();

    expect(canvas.observing).toBe(0);
  });
});
