import { describe, expect, it } from "vitest";
import type {
  AngleMeasurement,
  BodySide,
  ExerciseAnalysisResult,
} from "../../../contracts/analysis";
import type { ImageSize, PoseLandmark } from "../../../contracts/pose";
import {
  poseWithAngles,
  sideLandmarks,
  type Part,
} from "../../../test/squatPoses";
import {
  classifyDepth,
  classifyPosition,
  createSquatAnalyzer,
  defaultSquatThresholds as thresholds,
  type HipDepth,
  type SquatMeasurements,
  type SquatPosition,
} from "./squatAnalyzer";

const frameSize = { width: 640, height: 480 };
const analyzer = createSquatAnalyzer();

type Analysis = ExerciseAnalysisResult<SquatMeasurements>;

function analyze(
  landmarks: PoseLandmark[],
  previous: Analysis | null = null,
  imageSize: ImageSize = frameSize,
) {
  return analyzer.analyze(
    {
      status: "detected",
      frame: { imageSize, timestampMs: 0, landmarks },
    },
    previous,
  );
}

const body = (
  knee: number,
  thigh: number,
  side: BodySide = "left",
  facing: "left" | "right" = "right",
) => sideLandmarks(side, poseWithAngles(knee, thigh, facing), frameSize);

const without = (landmarks: PoseLandmark[], part: Part) =>
  landmarks.filter((landmark) => !landmark.name.endsWith(part));

function measured(analysis: Analysis) {
  if (analysis.status !== "complete") throw new Error(analysis.reason);
  return analysis.measurements;
}

const degrees = (measurement: AngleMeasurement) =>
  measurement.status === "available" ? measurement.degrees : null;

const messages = (analysis: Analysis) =>
  analysis.status === "complete"
    ? analysis.findings.map((finding) => finding.message)
    : [];

describe("classifyPosition", () => {
  const knee = (value: number): AngleMeasurement => ({
    status: "available",
    degrees: value,
  });

  it.each<[number, SquatPosition]>([
    [180, "standing"],
    [160, "standing"],
    [159.99, "partially-lowered"],
    [100.01, "partially-lowered"],
    [100, "lowered"],
    [40, "lowered"],
  ])("classifies a %s degree knee as %s", (value, expected) => {
    expect(classifyPosition(knee(value), undefined, thresholds)).toBe(expected);
  });

  it.each<[SquatPosition, number, SquatPosition]>([
    ["standing", 157, "standing"],
    ["standing", 156.99, "partially-lowered"],
    ["lowered", 103, "lowered"],
    ["lowered", 103.01, "partially-lowered"],
    ["partially-lowered", 159.99, "partially-lowered"],
    ["partially-lowered", 160, "standing"],
    ["partially-lowered", 100, "lowered"],
    ["standing", 90, "lowered"],
    ["unavailable", 158, "partially-lowered"],
  ])("after %s, classifies %s degrees as %s", (previous, value, expected) => {
    expect(classifyPosition(knee(value), previous, thresholds)).toBe(expected);
  });

  it("has no position without a knee angle", () => {
    expect(
      classifyPosition({ status: "unavailable" }, "lowered", thresholds),
    ).toBe("unavailable");
  });
});

describe("classifyDepth", () => {
  const thigh = (value: number): AngleMeasurement => ({
    status: "available",
    degrees: value,
  });

  it.each<[number, HipDepth]>([
    [45, "above-knee"],
    [10.01, "above-knee"],
    [10, "level-with-knee"],
    [0, "level-with-knee"],
    [-10, "level-with-knee"],
    [-10.01, "below-knee"],
  ])("reads a lowered %s degree thigh as %s", (value, expected) => {
    expect(
      classifyDepth(thigh(value), "lowered", undefined, thresholds),
    ).toBe(expected);
  });

  it.each<[number, HipDepth]>([
    [13, "level-with-knee"],
    [13.01, "above-knee"],
    [-13, "level-with-knee"],
    [-13.01, "below-knee"],
  ])("stays level up to the margin: %s is %s", (value, expected) => {
    expect(
      classifyDepth(thigh(value), "lowered", "level-with-knee", thresholds),
    ).toBe(expected);
  });

  it.each<[SquatPosition, number, HipDepth]>([
    ["standing", 90, "not-applicable"],
    ["standing", 0, "not-applicable"],
    ["partially-lowered", 30, "not-applicable"],
    ["partially-lowered", 5, "level-with-knee"],
    ["unavailable", 30, "unavailable"],
    ["unavailable", -20, "below-knee"],
  ])("when %s with a %s degree thigh reports %s", (position, value, expected) => {
    expect(classifyDepth(thigh(value), position, undefined, thresholds)).toBe(
      expected,
    );
  });
});

describe("createSquatAnalyzer", () => {
  describe.each(["left", "right"] as const)("facing %s", (facing) => {
    it.each<[number, number, SquatPosition, HipDepth]>([
      [175, 88, "standing", "not-applicable"],
      [130, 45, "partially-lowered", "not-applicable"],
      [90, 30, "lowered", "above-knee"],
      [80, 0, "lowered", "level-with-knee"],
      [60, -25, "lowered", "below-knee"],
    ])(
      "describes knee %s, thigh %s as %s, %s",
      (knee, thigh, position, depth) => {
        const result = measured(
          analyze(body(knee, thigh, "left", facing)),
        );

        expect(result).toMatchObject({ position, depth });
        expect(degrees(result.knee)).toBeCloseTo(knee, 8);
        expect(degrees(result.thigh)).toBeCloseTo(thigh, 8);
      },
    );
  });

  it.each([
    ["a landscape image", { width: 1280, height: 720 }, 1],
    ["a portrait image", { width: 720, height: 1280 }, 1],
    ["a subject three times larger", { width: 1920, height: 1440 }, 3],
    ["a distant subject", { width: 1920, height: 1440 }, 0.2],
  ])("reads the same depth in %s", (_case, size, scale) => {
    const pose = poseWithAngles(80, 25);
    const landmarks = sideLandmarks("left", pose, size).map((landmark) => ({
      ...landmark,
      x: landmark.x * scale,
      y: landmark.y * scale,
    }));

    const result = measured(analyze(landmarks, null, size));

    expect(result.depth).toBe("above-knee");
    expect(degrees(result.thigh)).toBeCloseTo(25, 8);
  });

  it("describes position and depth as findings", () => {
    expect(messages(analyze(body(80, 0)))).toEqual([
      "Lowered squat position detected.",
      "Hip is approximately level with knee.",
    ]);
    expect(messages(analyze(body(175, 88)))).toEqual([
      "Standing position detected.",
    ]);
  });

  it("uses one side for every value", () => {
    const landmarks = [
      ...body(175, 88, "left"),
      ...body(80, -25, "right"),
    ];
    const rightSide = measured(analyze(body(80, -25, "right")));
    const previous = analyze(body(80, -25, "right"));

    const result = measured(analyze(landmarks, previous));

    expect(result).toEqual(rightSide);
    expect(result).toMatchObject({ side: "right", position: "lowered" });
  });

  it("holds a position through jitter at a threshold", () => {
    const positions: SquatPosition[] = [];
    let previous: Analysis | null = null;

    for (const knee of [101, 99, 101, 102, 99.5, 104, 101, 100]) {
      previous = analyze(body(knee, 30), previous);
      positions.push(measured(previous).position);
    }

    expect(positions).toEqual([
      "partially-lowered",
      "lowered",
      "lowered",
      "lowered",
      "lowered",
      "partially-lowered",
      "partially-lowered",
      "lowered",
    ]);
  });

  it("keeps the other measurements when the ankle is hidden", () => {
    const analysis = analyze(without(body(80, -25), "ankle"));
    const result = measured(analysis);

    expect(result).toMatchObject({
      position: "unavailable",
      depth: "below-knee",
    });
    expect(result.knee.status).toBe("unavailable");
    expect(result.hip.status).toBe("available");
    expect(messages(analysis)[0]).toMatch(/keep your hip, knee, and ankle/i);
  });

  it("classifies from the knee when the shoulder is hidden", () => {
    const result = measured(analyze(without(body(80, 0), "shoulder")));

    expect(result).toMatchObject({
      position: "lowered",
      depth: "level-with-knee",
    });
    expect(result.hip.status).toBe("unavailable");
  });

  it("reports insufficient landmarks without a hip and knee", () => {
    expect(analyze(without(body(80, 0), "knee"))).toEqual({
      status: "unavailable",
      exercise: "squat",
      reason: "insufficient-landmarks",
    });
  });

  it("reports no pose separately", () => {
    expect(
      analyzer.analyze({ status: "no-pose-detected", timestampMs: 0 }),
    ).toEqual({
      status: "unavailable",
      exercise: "squat",
      reason: "no-pose-detected",
    });
  });

  it("uses the thresholds it is given", () => {
    const strict = createSquatAnalyzer({
      ...thresholds,
      loweredKneeDegrees: 70,
    });

    const result = strict.analyze({
      status: "detected",
      frame: {
        imageSize: frameSize,
        timestampMs: 0,
        landmarks: body(80, 0),
      },
    });

    expect(measured(result).position).toBe("partially-lowered");
  });
});

describe("classification history", () => {
  const noPose = { status: "no-pose-detected", timestampMs: 0 } as const;

  // Just inside each margin, so the result shows whether history was applied.
  const nearLowered = (side: BodySide) => body(102, 12, side);
  const lowered = (side: BodySide) => body(99, 5, side);
  const both = [...body(80, 30, "left"), ...body(80, 30, "right")];

  it("applies while the same side is tracked without interruption", () => {
    let analysis = analyze(lowered("left"));

    for (let frame = 0; frame < 3; frame += 1) {
      analysis = analyze(nearLowered("left"), analysis);
      expect(measured(analysis)).toMatchObject({
        position: "lowered",
        depth: "level-with-knee",
      });
    }
  });

  it.each([
    ["left", "right"],
    ["right", "left"],
  ] as const)("is dropped when switching from %s to %s", (from, to) => {
    const result = measured(
      analyze(nearLowered(to), analyze(lowered(from))),
    );

    expect(result).toMatchObject({
      side: to,
      position: "partially-lowered",
      depth: "not-applicable",
    });
  });

  it("does not carry a standing position to the other side", () => {
    const standing = analyze(body(175, 88, "left"));

    const result = measured(analyze(body(158, 70, "right"), standing));

    expect(result.position).toBe("partially-lowered");
  });

  it.each([1, 3])(
    "is dropped after %s frames of unreliable tracking",
    (frames) => {
      let analysis = analyze(lowered("left"));
      for (let frame = 0; frame < frames; frame += 1) {
        analysis = analyze([], analysis);
      }
      expect(analysis).toMatchObject({ reason: "insufficient-landmarks" });

      const result = measured(analyze(nearLowered("left"), analysis));

      expect(result).toMatchObject({
        position: "partially-lowered",
        depth: "not-applicable",
      });
    },
  );

  it("keeps the side preference through unreliable tracking", () => {
    let analysis = analyze(body(80, 30, "right"));
    analysis = analyze([], analysis);
    analysis = analyze([], analysis);

    expect(measured(analyze(both, analysis)).side).toBe("right");
  });

  it("forgets the side preference when there is no pose", () => {
    const rightSide = analyze(body(80, 30, "right"));
    const lost = analyzer.analyze(noPose, analyze([], rightSide));

    expect(measured(analyze(both, lost)).side).toBe("left");
  });
});
