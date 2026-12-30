import type { PoseEstimator } from "../../contracts/pose";

/** Loads the provider on demand, so none of it runs before tracking starts. */
export async function loadPoseEstimator(): Promise<PoseEstimator> {
  const { createMediaPipePoseEstimator } = await import(
    "./mediaPipePoseEstimator"
  );
  return createMediaPipePoseEstimator();
}
