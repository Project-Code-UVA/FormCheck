import type { AngleMeasurement, BodySide } from "../../../contracts/analysis";
import type { PoseFrame, PoseLandmark } from "../../../contracts/pose";
import { isReliableLandmark } from "../../pose-estimation/landmarkReliability";
import { angleAtDegrees, toPixelPoint } from "../geometry/angle";

export interface SquatAngles {
  /** Null when neither angle can be measured on either side. */
  side: BodySide | null;
  knee: AngleMeasurement;
  hip: AngleMeasurement;
}

type Part = "shoulder" | "hip" | "knee" | "ankle";

// The middle landmark is the joint being measured.
const kneeParts = ["hip", "knee", "ankle"] as const;
const hipParts = ["shoulder", "hip", "knee"] as const;

const unavailable: AngleMeasurement = { status: "unavailable" };

function measureSide(frame: PoseFrame, side: BodySide) {
  const used: PoseLandmark[] = [];

  function measure(parts: readonly [Part, Part, Part]): AngleMeasurement {
    const landmarks = parts.flatMap((part) => {
      const found = frame.landmarks.find(
        ({ name }) => name === `${side}_${part}`,
      );
      return found && isReliableLandmark(found) ? [found] : [];
    });
    if (landmarks.length !== parts.length) return unavailable;

    const [first, vertex, last] = landmarks.map((landmark) =>
      toPixelPoint(landmark, frame.imageSize),
    );
    const degrees =
      first && vertex && last ? angleAtDegrees(first, vertex, last) : null;
    if (degrees === null) return unavailable;

    used.push(...landmarks);
    return { status: "available", degrees };
  }

  const knee = measure(kneeParts);
  const hip = measure(hipParts);
  const scores = used
    .flatMap((l) => [l.visibility, l.confidence])
    .filter((score) => score !== undefined);

  return {
    side,
    knee,
    hip,
    available: [knee, hip].filter((m) => m.status === "available").length,
    /** The lowest reported score behind the angles, if any was reported. */
    weakestScore: scores.length ? Math.min(...scores) : null,
  };
}

type SideMeasurement = ReturnType<typeof measureSide>;

/**
 * Prefers the side that yields more angles, then the previous side. With
 * neither to go on, the better-scored side wins, and the left if unscored.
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
  if (previous) return previous === "left" ? left : right;

  const rightScoresHigher =
    left.weakestScore !== null &&
    right.weakestScore !== null &&
    right.weakestScore > left.weakestScore;
  return rightScoresHigher ? right : left;
}

/**
 * Knee and hip angles from one side of the body, in the plane of the image.
 * Pass the side used for the last frame so that it is kept while it suffices.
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
  return chosen
    ? { side: chosen.side, knee: chosen.knee, hip: chosen.hip }
    : { side: null, knee: unavailable, hip: unavailable };
}
