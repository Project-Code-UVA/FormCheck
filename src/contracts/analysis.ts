import type { PoseDetectionResult } from "./pose";

export type ExerciseId = "squat";

export type FormFindingSeverity = "info" | "warning" | "error";

/** An anatomical side of the person, not a side of the screen. */
export type BodySide = "left" | "right";

export type AngleMeasurement =
  /** Unrounded degrees from 0 to 180; 180 is a straight joint. */
  | { status: "available"; degrees: number }
  | { status: "unavailable" };

export interface FormFinding {
  code: string;
  severity: FormFindingSeverity;
  message: string;
}

export type ExerciseAnalysisResult =
  | {
      status: "complete";
      exercise: ExerciseId;
      findings: readonly FormFinding[];
    }
  | {
      status: "unavailable";
      exercise: ExerciseId;
      reason: "no-pose-detected" | "insufficient-landmarks";
    };

export interface ExerciseAnalyzer {
  analyze(result: PoseDetectionResult): ExerciseAnalysisResult;
}
