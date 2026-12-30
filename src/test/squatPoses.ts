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

/**
 * A pose with an exact knee angle and thigh elevation (90 is a vertical thigh,
 * 0 level, negative below the knee), in a 640x480 frame.
 */
export function poseWithAngles(
  kneeDegrees: number,
  thighDegrees: number,
  facing: "left" | "right" = "right",
): Pixels {
  const length = 100;
  const [kneeX, kneeY] = [320, 300];
  // Point from the knee at an angle in image coordinates, facing right.
  const from = ([x, y]: readonly [number, number], degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return [
      x + length * Math.cos(radians),
      y + length * Math.sin(radians),
    ] as const;
  };
  const thighDirection = 180 + thighDegrees;
  const hip = from([kneeX, kneeY], thighDirection);
  const pose: Pixels = {
    shoulder: [hip[0], hip[1] - length],
    hip,
    knee: [kneeX, kneeY],
    ankle: from([kneeX, kneeY], thighDirection - kneeDegrees),
  };
  if (facing === "right") return pose;

  const mirror = ([x, y]: readonly [number, number]) => [640 - x, y] as const;
  return {
    shoulder: mirror(pose.shoulder),
    hip: mirror(pose.hip),
    knee: mirror(pose.knee),
    ankle: mirror(pose.ankle),
  };
}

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
