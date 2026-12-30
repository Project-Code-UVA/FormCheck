import type {
  AngleMeasurement,
  ExerciseAnalyzer,
  FormFinding,
} from "../../../contracts/analysis";
import { measureSquatAngles, type SquatAngles } from "./squatAngles";

/**
 * Provisional heuristics for describing a position, not standards of form. They
 * have not been validated against measured squats.
 */
export interface SquatThresholds {
  /** A knee angle at or above this is standing. */
  standingKneeDegrees: number;
  /** A knee angle at or below this is lowered. */
  loweredKneeDegrees: number;
  /** A thigh within this of horizontal puts the hip level with the knee. */
  levelThighDegrees: number;
  /**
   * How far past a threshold an angle must go to leave standing, lowered, or
   * level, so that jitter at a boundary does not flicker.
   */
  stabilizationDegrees: number;
}

export const defaultSquatThresholds: SquatThresholds = {
  standingKneeDegrees: 160,
  loweredKneeDegrees: 100,
  levelThighDegrees: 10,
  stabilizationDegrees: 3,
};

/** The position in one instant; it says nothing about the direction of travel. */
export type SquatPosition =
  | "standing"
  | "partially-lowered"
  | "lowered"
  | "unavailable";

export type HipDepth =
  | "above-knee"
  | "level-with-knee"
  | "below-knee"
  /** Not reported until the body is lowered. */
  | "not-applicable"
  | "unavailable";

export interface SquatMeasurements extends SquatAngles {
  position: SquatPosition;
  depth: HipDepth;
}

export function classifyPosition(
  knee: AngleMeasurement,
  previous: SquatPosition | undefined,
  thresholds: SquatThresholds,
): SquatPosition {
  if (knee.status === "unavailable") return "unavailable";

  const margin = thresholds.stabilizationDegrees;
  const standing =
    thresholds.standingKneeDegrees - (previous === "standing" ? margin : 0);
  const lowered =
    thresholds.loweredKneeDegrees + (previous === "lowered" ? margin : 0);
  if (knee.degrees >= standing) return "standing";
  return knee.degrees <= lowered ? "lowered" : "partially-lowered";
}

/**
 * Compares hip and knee height through the thigh's angle, which does not depend
 * on image size or distance from the camera.
 */
export function classifyDepth(
  thigh: AngleMeasurement,
  position: SquatPosition,
  previous: HipDepth | undefined,
  thresholds: SquatThresholds,
): HipDepth {
  if (thigh.status === "unavailable") return "unavailable";

  const tolerance =
    thresholds.levelThighDegrees +
    (previous === "level-with-knee" ? thresholds.stabilizationDegrees : 0);
  const relation =
    Math.abs(thigh.degrees) <= tolerance
      ? "level-with-knee"
      : thigh.degrees > 0
        ? "above-knee"
        : "below-knee";

  if (position === "lowered") return relation;
  if (position !== "standing" && relation !== "above-knee") return relation;
  // Without a position, a high hip could be anything from standing down.
  return position === "unavailable" ? "unavailable" : "not-applicable";
}

const positionFindings: Record<SquatPosition, FormFinding> = {
  standing: {
    code: "squat.position.standing",
    severity: "info",
    message: "Standing position detected.",
  },
  "partially-lowered": {
    code: "squat.position.partially-lowered",
    severity: "info",
    message: "Partially lowered position detected.",
  },
  lowered: {
    code: "squat.position.lowered",
    severity: "info",
    message: "Lowered squat position detected.",
  },
  unavailable: {
    code: "squat.position.unavailable",
    severity: "warning",
    message: "Keep your hip, knee, and ankle in view to see your position.",
  },
};

const depthFindings: Partial<Record<HipDepth, FormFinding>> = {
  "above-knee": {
    code: "squat.depth.above-knee",
    severity: "info",
    message: "Hip is above knee level.",
  },
  "level-with-knee": {
    code: "squat.depth.level-with-knee",
    severity: "info",
    message: "Hip is approximately level with knee.",
  },
  "below-knee": {
    code: "squat.depth.below-knee",
    severity: "info",
    message: "Hip is below knee level.",
  },
};

export function createSquatAnalyzer(
  thresholds: SquatThresholds = defaultSquatThresholds,
): ExerciseAnalyzer<SquatMeasurements> {
  return {
    analyze(result, previous) {
      if (result.status === "no-pose-detected") {
        return {
          status: "unavailable",
          exercise: "squat",
          reason: "no-pose-detected",
        };
      }

      const last =
        previous?.status === "complete" ? previous.measurements : undefined;
      const preferredSide =
        previous?.status === "unavailable"
          ? previous.preferredSide
          : last?.side;
      const angles = measureSquatAngles(result.frame, preferredSide ?? null);
      if (!angles.side) {
        return {
          status: "unavailable",
          exercise: "squat",
          reason: "insufficient-landmarks",
          ...(preferredSide && { preferredSide }),
        };
      }

      // A description only carries over on the side it was made from.
      const history = last?.side === angles.side ? last : undefined;
      const position = classifyPosition(
        angles.knee,
        history?.position,
        thresholds,
      );
      const depth = classifyDepth(
        angles.thigh,
        position,
        history?.depth,
        thresholds,
      );
      const depthFinding = depthFindings[depth];

      return {
        status: "complete",
        exercise: "squat",
        measurements: { ...angles, position, depth },
        findings: [
          positionFindings[position],
          ...(depthFinding ? [depthFinding] : []),
        ],
      };
    },
  };
}
