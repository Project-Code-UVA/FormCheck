import type { PoseDetectionResult } from "./pose";

export type ExerciseId = "squat";

export type FormFindingSeverity = "info" | "warning" | "error";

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
