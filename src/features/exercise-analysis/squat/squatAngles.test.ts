import { describe, expect, it } from "vitest";
import type { AngleMeasurement, BodySide } from "../../../contracts/analysis";
import type { ImageSize, PoseLandmark } from "../../../contracts/pose";
import {
  bentPose,
  sideLandmarks,
  standingPose,
  type Part,
} from "../../../test/squatPoses";
import { measureSquatAngles } from "./squatAngles";

const landscape = { width: 640, height: 480 };

const left = sideLandmarks("left", bentPose, landscape);
const right = sideLandmarks("right", standingPose, landscape);

function measure(
  landmarks: PoseLandmark[],
  previous: BodySide | null = null,
  imageSize: ImageSize = landscape,
) {
  return measureSquatAngles(
    { imageSize, timestampMs: 0, landmarks },
    previous,
  );
}

const degrees = (measurement: AngleMeasurement) =>
  measurement.status === "available" ? Math.round(measurement.degrees) : null;

function summarize(angles: ReturnType<typeof measure>) {
  return [angles.side, degrees(angles.knee), degrees(angles.hip)];
}

const change = (
  landmarks: PoseLandmark[],
  part: Part,
  values: Partial<PoseLandmark>,
) =>
  landmarks.map((landmark) =>
    landmark.name.endsWith(part) ? { ...landmark, ...values } : landmark,
  );

const without = (landmarks: PoseLandmark[], part: Part) =>
  landmarks.filter((landmark) => !landmark.name.endsWith(part));

describe("measureSquatAngles", () => {
  it("measures the knee from hip-knee-ankle and the hip from shoulder-hip-knee", () => {
    expect(summarize(measure(left))).toEqual(["left", 90, 135]);
  });

  it.each([
    ["landscape", { width: 1280, height: 720 }],
    ["portrait", { width: 720, height: 1280 }],
  ])("corrects for a %s image's aspect ratio", (_case, size) => {
    const landmarks = sideLandmarks("left", bentPose, size);

    expect(summarize(measure(landmarks, null, size))).toEqual([
      "left",
      90,
      135,
    ]);
  });

  it.each([
    ["missing", (l: PoseLandmark[]) => without(l, "ankle")],
    ["barely visible", (l: PoseLandmark[]) => change(l, "ankle", { visibility: 0.4 })],
    ["unlikely to be present", (l: PoseLandmark[]) => change(l, "ankle", { confidence: 0.4 })],
    ["outside the image", (l: PoseLandmark[]) => change(l, "ankle", { y: 1.1 })],
  ])("keeps the hip angle when the ankle is %s", (_case, damage) => {
    expect(summarize(measure(damage(left)))).toEqual(["left", null, 135]);
  });

  it("keeps the knee angle when the shoulder is missing", () => {
    expect(summarize(measure(without(left, "shoulder")))).toEqual([
      "left",
      90,
      null,
    ]);
  });

  it("measures landmarks that report no scores", () => {
    const unscored = sideLandmarks("left", bentPose, landscape, {});

    expect(summarize(measure(unscored))).toEqual(["left", 90, 135]);
  });

  it("reports nothing when neither side can be measured", () => {
    const landmarks = [...without(left, "knee"), ...without(right, "hip")];

    expect(summarize(measure(landmarks, "left"))).toEqual([null, null, null]);
  });

  it("measures the thigh from the hip and knee alone", () => {
    const landmarks = without(without(left, "shoulder"), "ankle");

    const angles = measure(landmarks);

    expect(summarize(angles)).toEqual(["left", null, null]);
    expect(angles.thigh).toEqual({ status: "available", degrees: 0 });
  });

  it("reports nothing for invalid image dimensions", () => {
    const size = { width: 0, height: 0 };

    expect(summarize(measure(left, null, size))).toEqual([null, null, null]);
  });

  it("marks an angle with coincident joints unavailable", () => {
    const hip = left.find((l) => l.name === "left_hip")!;
    const collapsed = change(left, "shoulder", { x: hip.x, y: hip.y });

    expect(summarize(measure(collapsed))).toEqual(["left", 90, null]);
  });

  it("never borrows a landmark from the other side", () => {
    const landmarks = [
      ...without(left, "ankle"),
      ...right.filter((l) => l.name === "right_ankle"),
    ];

    expect(summarize(measure(landmarks))).toEqual(["left", null, 135]);
  });
});

describe("side selection", () => {
  const both = [...left, ...right];

  it("starts with the better-scored side", () => {
    const rightIsClearer = [
      ...sideLandmarks("left", bentPose, landscape, { visibility: 0.6 }),
      ...right,
    ];

    expect(measure(rightIsClearer).side).toBe("right");
  });

  it("starts with the left side when the scores cannot decide", () => {
    const unscored = [
      ...sideLandmarks("right", standingPose, landscape, {}),
      ...sideLandmarks("left", bentPose, landscape, {}),
    ];

    expect(measure(unscored).side).toBe("left");
    expect(measure(both).side).toBe("left");
  });

  it.each(["left", "right"] as const)(
    "keeps the %s side even when the other scores higher",
    (side) => {
      const landmarks = [
        ...sideLandmarks(side, bentPose, landscape, { visibility: 0.55 }),
        ...sideLandmarks(
          side === "left" ? "right" : "left",
          standingPose,
          landscape,
        ),
      ];

      expect(summarize(measure(landmarks, side))).toEqual([side, 90, 135]);
    },
  );

  it("switches when the other side can measure more", () => {
    const landmarks = [...left, ...without(right, "shoulder")];

    expect(summarize(measure(landmarks, "right"))).toEqual(["left", 90, 135]);
  });

  it("stays while the other side can measure no more", () => {
    const landmarks = [
      ...without(left, "shoulder"),
      ...without(right, "shoulder"),
    ];

    expect(measure(landmarks, "right").side).toBe("right");
  });

  describe("when both sides measure the same number of values", () => {
    // Without an ankle there is no knee angle; without a shoulder, no hip angle.
    const sides = { left, right };
    const angles = { left: [90, 135], right: [180, 180] };

    it.each([
      ["left", "right"],
      ["right", "left"],
    ] as const)(
      "prefers the knee angle over keeping the %s side",
      (previous, other) => {
        const landmarks = [
          ...without(sides[previous], "ankle"),
          ...without(sides[other], "shoulder"),
        ];

        expect(summarize(measure(landmarks, previous))).toEqual([
          other,
          angles[other][0],
          null,
        ]);
      },
    );

    it("prefers the knee angle over better scores", () => {
      const landmarks = [
        ...without(sideLandmarks("left", bentPose, landscape), "ankle"),
        ...without(
          sideLandmarks("right", standingPose, landscape, {
            visibility: 0.55,
          }),
          "shoulder",
        ),
      ];

      expect(measure(landmarks).side).toBe("right");
    });

    it("keeps the previous side when both have a knee angle", () => {
      const landmarks = [
        ...without(left, "shoulder"),
        ...without(right, "shoulder"),
      ];

      expect(summarize(measure(landmarks, "right"))).toEqual([
        "right",
        180,
        null,
      ]);
    });

    it("keeps the previous side when neither has a knee angle", () => {
      const landmarks = [
        ...without(left, "ankle"),
        ...without(right, "ankle"),
      ];

      expect(summarize(measure(landmarks, "right"))).toEqual([
        "right",
        null,
        180,
      ]);
    });
  });
});
