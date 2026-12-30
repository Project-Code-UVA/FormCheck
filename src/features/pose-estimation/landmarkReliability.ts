import type { PoseLandmark } from "../../contracts/pose";

/** Scores below this are too unreliable to draw or measure. */
export const MIN_LANDMARK_SCORE = 0.5;

/**
 * A score the provider did not report does not count against a landmark.
 * Positions outside the source image are guesses, so they are not used.
 */
export function isReliableLandmark({
  x,
  y,
  visibility,
  confidence,
}: PoseLandmark) {
  return (
    x >= 0 &&
    x <= 1 &&
    y >= 0 &&
    y <= 1 &&
    (visibility === undefined || visibility >= MIN_LANDMARK_SCORE) &&
    (confidence === undefined || confidence >= MIN_LANDMARK_SCORE)
  );
}
