import { useEffect, type RefObject } from "react";

interface CameraPreviewProps {
  stream: MediaStream;
  /** Lets the caller read frames from the live video element. */
  videoRef: RefObject<HTMLVideoElement | null>;
}

export function CameraPreview({ stream, videoRef }: CameraPreviewProps) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    return () => {
      video.srcObject = null;
    };
  }, [stream, videoRef]);

  return (
    <video
      ref={videoRef}
      className="camera-preview"
      aria-label="Live camera preview"
      autoPlay
      muted
      playsInline
    />
  );
}
