import { useState } from "react";
import type { ExerciseAnalysisResult } from "../contracts/analysis";
import type { PoseDetectionResult } from "../contracts/pose";
import {
  createSquatAnalyzer,
  type SquatMeasurements,
} from "../features/exercise-analysis/squat/squatAnalyzer";

type SquatAnalysis = ExerciseAnalysisResult<SquatMeasurements>;

const analyzer = createSquatAnalyzer();

interface Analyzed {
  result: PoseDetectionResult | null;
  analysis: SquatAnalysis | null;
}

/** The analysis of the current pose result only, or null without one. */
export function useSquatAnalysis(
  result: PoseDetectionResult | null,
): SquatAnalysis | null {
  const [state, setState] = useState<Analyzed>({
    result: null,
    analysis: null,
  });

  if (state.result === result) return state.analysis;

  // Updated during render, so that it is never a frame out of date.
  const analysis = result ? analyzer.analyze(result, state.analysis) : null;
  setState({ result, analysis });
  return analysis;
}
