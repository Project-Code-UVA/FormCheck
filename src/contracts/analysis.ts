import type { PoseDetectionResult } from "./pose";

export type ExerciseId = "squat";

export type FormFindingSeverity = "info" | "warning" | "error";

/** An anatomical side of the person, not a side of the screen. */
export type BodySide = "left" | "right";

export type AngleMeasurement =
  /**
   * Unrounded degrees. For a joint, 0 to 180 with 180 straight; for a segment's
   * elevation, -90 to 90 with 0 horizontal.
   */
  | { status: "available"; degrees: number }
  | { status: "unavailable" };

export interface FormFinding {
  code: string;
  severity: FormFindingSeverity;
  message: string;
}

/** `Measurements` is defined by each exercise's analysis. */
export type ExerciseAnalysisResult<Measurements = unknown> =
  | {
      status: "complete";
      exercise: ExerciseId;
      measurements: Measurements;
      findings: readonly FormFinding[];
    }
  | {
      status: "unavailable";
      exercise: ExerciseId;
      reason: "no-pose-detected" | "insufficient-landmarks";
      /**
       * The body side to return to once landmarks recover. Nothing else about
       * earlier frames survives unreliable tracking.
       */
      preferredSide?: BodySide;
    };

export interface ExerciseAnalyzer<Measurements = unknown> {
  /**
   * Deterministic. Anything carried between frames comes from `previous`, the
   * result for the frame before, or null when tracking starts afresh.
   */
  analyze(
    result: PoseDetectionResult,
    previous?: ExerciseAnalysisResult<Measurements> | null,
  ): ExerciseAnalysisResult<Measurements>;
}
