import { describe, expect, it } from "vitest";
import type { PoseFrame, PoseLandmark } from "../../contracts/pose";
import { buildSkeleton, containedRect } from "./skeleton";

const imageSize = { width: 640, height: 480 };

const hip: PoseLandmark = { name: "left_hip", x: 0.5, y: 0.5, z: 0 };
const knee: PoseLandmark = { name: "left_knee", x: 0.5, y: 0.75, z: 0 };

function build(landmarks: PoseLandmark[], display = imageSize) {
  const frame: PoseFrame = { imageSize, timestampMs: 0, landmarks };
  return buildSkeleton(frame, display);
}

describe("containedRect", () => {
  it.each([
    ["matching ratios", imageSize, { x: 0, y: 0, width: 640, height: 480 }],
    [
      "a wider box",
      { width: 800, height: 450 },
      { x: 100, y: 0, width: 600, height: 450 },
    ],
    [
      "a taller box",
      { width: 320, height: 400 },
      { x: 0, y: 80, width: 320, height: 240 },
    ],
  ])("fits the whole source into %s", (_case, display, expected) => {
    expect(containedRect(imageSize, display)).toEqual(expected);
  });

  it("handles a portrait source", () => {
    expect(
      containedRect(
        { width: 480, height: 640 },
        { width: 640, height: 480 },
      ),
    ).toEqual({ x: 140, y: 0, width: 360, height: 480 });
  });
});

describe("buildSkeleton", () => {
  it("maps landmarks into the letterboxed video, not the whole box", () => {
    const { joints, bones } = build(
      [
        { ...hip, x: 0, y: 0 },
        { ...knee, x: 1, y: 1 },
      ],
      { width: 800, height: 450 },
    );

    expect(joints).toEqual([
      { x: 100, y: 0 },
      { x: 700, y: 450 },
    ]);
    expect(bones).toEqual([joints]);
  });

  it("leaves out face and finger landmarks", () => {
    const skeleton = build(
      (
        ["nose", "left_eye", "mouth_left", "left_index", "left_thumb"] as const
      ).map((name) => ({ ...hip, name })),
    );

    expect(skeleton).toEqual({ joints: [], bones: [] });
  });

  it("draws nothing between joints when one is missing", () => {
    const { joints, bones } = build([hip]);

    expect(joints).toHaveLength(1);
    expect(bones).toHaveLength(0);
  });

  it.each([
    ["low visibility", { visibility: 0.3 }],
    ["low presence confidence", { confidence: 0.3 }],
    ["a position outside the image", { x: 1.02 }],
    ["an invalid position", { y: Number.NaN }],
  ])("omits a joint with %s and its connections", (_case, change) => {
    const { joints, bones } = build([hip, { ...knee, ...change }]);

    expect(joints).toHaveLength(1);
    expect(bones).toHaveLength(0);
  });

  it.each([
    ["both scores are high", { visibility: 0.9, confidence: 0.9 }],
    ["only visibility is reported", { visibility: 0.9 }],
    ["no score is reported", {}],
  ])("keeps a joint when %s", (_case, scores) => {
    expect(build([hip, { ...knee, ...scores }]).bones).toHaveLength(1);
  });
});
