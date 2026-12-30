import { useState } from "react";
import type { BodySide } from "../contracts/analysis";
import type { PoseFrame } from "../contracts/pose";
import {
  measureSquatAngles,
  type SquatAngles,
} from "../features/exercise-analysis/squat/squatAngles";

interface Measured {
  frame: PoseFrame | null;
  angles: SquatAngles | null;
  preferredSide: BodySide | null;
}

/**
 * Angles for the current frame only, or null without one. The body side carries
 * over between frames and is forgotten when the pose is lost.
 */
export function useSquatAngles(frame: PoseFrame | null): SquatAngles | null {
  const [measured, setMeasured] = useState<Measured>({
    frame: null,
    angles: null,
    preferredSide: null,
  });

  if (measured.frame === frame) return measured.angles;

  // Updated during render, so that angles are never a frame out of date.
  const angles = frame
    ? measureSquatAngles(frame, measured.preferredSide)
    : null;
  setMeasured({
    frame,
    angles,
    preferredSide: angles ? (angles.side ?? measured.preferredSide) : null,
  });
  return angles;
}
