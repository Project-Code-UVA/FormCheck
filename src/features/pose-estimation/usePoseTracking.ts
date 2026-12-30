import { useEffect, useState, type RefObject } from "react";
import { loadPoseEstimator } from "./loadPoseEstimator";
import { startPoseTracking, type PoseTrackingState } from "./poseTracker";

/** Tracks poses in the video while there is a stream, otherwise returns null. */
export function usePoseTracking(
  videoRef: RefObject<HTMLVideoElement | null>,
  stream: MediaStream | null,
): PoseTrackingState | null {
  const [latest, setLatest] = useState<{
    stream: MediaStream;
    state: PoseTrackingState;
  } | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!stream || !video) return;
    return startPoseTracking(
      video,
      stream.getVideoTracks()[0],
      loadPoseEstimator,
      (state) => setLatest({ stream, state }),
    );
  }, [stream, videoRef]);

  if (!stream) return null;
  // State left over from an earlier stream is never shown.
  return latest?.stream === stream ? latest.state : { status: "loading" };
}
