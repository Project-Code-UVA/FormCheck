import { useLayoutEffect, useRef } from "react";
import type { PoseFrame } from "../../contracts/pose";
import { drawPose } from "./drawPose";

/**
 * A canvas to lay exactly over a video shown with `object-fit: contain`.
 * It redraws only when the pose or its own size changes.
 */
export function PoseOverlay({ frame }: { frame: PoseFrame | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef(frame);

  // Layout effects, so an outdated skeleton is never painted.
  useLayoutEffect(() => {
    frameRef.current = frame;
    if (canvasRef.current) drawPose(canvasRef.current, frame);
  }, [frame]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() =>
      drawPose(canvas, frameRef.current),
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={canvasRef} className="pose-overlay" aria-hidden="true" />;
}
