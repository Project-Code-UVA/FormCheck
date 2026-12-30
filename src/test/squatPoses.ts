// Side-view poses with known angles, shared by squat tests.
import type { BodySide } from "../contracts/analysis";
import type { ImageSize, PoseLandmark } from "../contracts/pose";

export type Part = "shoulder" | "hip" | "knee" | "ankle";

type Pixels = Record<Part, readonly [number, number]>;

/** Knee 90 degrees, hip 135 degrees. */
export const bentPose: Pixels = {
  shoulder: [224, 144],
  hip: [320, 240],
  knee: [416, 240],
  ankle: [416, 384],
};

/** Knee and hip both straight. */
export const standingPose: Pixels = {
  shoulder: [320, 96],
  hip: [320, 200],
  knee: [320, 304],
  ankle: [320, 408],
};

/** Landmarks for one side, normalized to an image of the given size. */
export function sideLandmarks(
  side: BodySide,
  pose: Pixels,
  { width, height }: ImageSize,
  scores: Partial<Pick<PoseLandmark, "visibility" | "confidence">> = {
    visibility: 0.9,
    confidence: 0.9,
  },
): PoseLandmark[] {
  return (Object.keys(pose) as Part[]).map((part) => ({
    name: `${side}_${part}`,
    x: pose[part][0] / width,
    y: pose[part][1] / height,
    z: 0,
    ...scores,
  }));
}
