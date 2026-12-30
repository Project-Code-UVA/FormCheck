import type { AngleMeasurement, BodySide } from "../../../contracts/analysis";
import type { PoseFrame, PoseLandmark } from "../../../contracts/pose";
import { isReliableLandmark } from "../../pose-estimation/landmarkReliability";
import {
  angleAtDegrees,
  elevationDegrees,
  toPixelPoint,
  type Point2D,
} from "../geometry/angle";

export interface SquatAngles {
  /** Null when nothing can be measured on either side. */
  side: BodySide | null;
  knee: AngleMeasurement;
  hip: AngleMeasurement;
  /** Elevation of the knee-to-hip line; positive while the hip is higher. */
  thigh: AngleMeasurement;
}

type Part = "shoulder" | "hip" | "knee" | "ankle";

// For the joint angles, the middle landmark is the joint being measured.
const kneeParts = ["hip", "knee", "ankle"] as const;
const hipParts = ["shoulder", "hip", "knee"] as const;
const thighParts = ["knee", "hip"] as const;

const unavailable: AngleMeasurement = { status: "unavailable" };

function measureSide(frame: PoseFrame, side: BodySide) {
  const used: PoseLandmark[] = [];

  function measure(
    parts: readonly Part[],
    calculate: (points: Point2D[]) => number | null,
  ): AngleMeasurement {
    const landmarks = parts.flatMap((part) => {
      const found = frame.landmarks.find(
        ({ name }) => name === `${side}_${part}`,
      );
      return found && isReliableLandmark(found) ? [found] : [];
    });
    if (landmarks.length !== parts.length) return unavailable;

    const points = landmarks.flatMap(
      (landmark) => toPixelPoint(landmark, frame.imageSize) ?? [],
    );
    if (points.length !== parts.length) return unavailable;
    const degrees = calculate(points);
    if (degrees === null) return unavailable;

    used.push(...landmarks);
    return { status: "available", degrees };
  }

  const joint = ([first, vertex, last]: Point2D[]) =>
    angleAtDegrees(first, vertex, last);
  const knee = measure(kneeParts, joint);
  const hip = measure(hipParts, joint);
  const thigh = measure(thighParts, ([from, to]) => elevationDegrees(from, to));
  const scores = used
    .flatMap((l) => [l.visibility, l.confidence])
    .filter((score) => score !== undefined);

  return {
    side,
    knee,
    hip,
    thigh,
    available: [knee, hip, thigh].filter((m) => m.status === "available")
      .length,
    /** The lowest reported score behind them, if any was reported. */
    weakestScore: scores.length ? Math.min(...scores) : null,
  };
}

type SideMeasurement = ReturnType<typeof measureSide>;

/**
 * Prefers, in order: the side with more measurements, the side with a knee
 * angle (which decides the position), the previous side, then the better-scored
 * side, and the left if unscored.
 */
function chooseSide(
  left: SideMeasurement,
  right: SideMeasurement,
  previous: BodySide | null,
): SideMeasurement | null {
  if (!left.available && !right.available) return null;
  if (left.available !== right.available) {
    return left.available > right.available ? left : right;
  }
  if (left.knee.status !== right.knee.status) {
    return left.knee.status === "available" ? left : right;
  }
  if (previous) return previous === "left" ? left : right;

  const rightScoresHigher =
    left.weakestScore !== null &&
    right.weakestScore !== null &&
    right.weakestScore > left.weakestScore;
  return rightScoresHigher ? right : left;
}

/**
 * Knee, hip, and thigh angles from one side of the body, in the plane of the
 * image. Pass the last side used so that it is kept while it suffices.
 */
export function measureSquatAngles(
  frame: PoseFrame,
  previousSide: BodySide | null,
): SquatAngles {
  const chosen = chooseSide(
    measureSide(frame, "left"),
    measureSide(frame, "right"),
    previousSide,
  );
  if (!chosen) {
    return {
      side: null,
      knee: unavailable,
      hip: unavailable,
      thigh: unavailable,
    };
  }
  const { side, knee, hip, thigh } = chosen;
  return { side, knee, hip, thigh };
}
