import type { PoseFrame } from "../../contracts/pose";
import { buildSkeleton, type Skeleton } from "./skeleton";

// Mint over a soft dark edge, so it stays visible on light and dark video.
const LINE_COLOR = "#b4ecd6";
const EDGE_COLOR = "rgb(16 40 34 / 45%)";

function drawSkeleton(
  context: CanvasRenderingContext2D,
  { joints, bones }: Skeleton,
) {
  context.lineCap = "round";
  context.lineJoin = "round";

  for (const [color, width] of [
    [EDGE_COLOR, 4.5],
    [LINE_COLOR, 2],
  ] as const) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    for (const [from, to] of bones) {
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
    }
    context.stroke();
  }

  context.fillStyle = LINE_COLOR;
  context.strokeStyle = EDGE_COLOR;
  context.lineWidth = 1.5;
  for (const { x, y } of joints) {
    context.beginPath();
    context.arc(x, y, 3.5, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  }
}

/** Replaces the canvas contents with the pose, or clears them without one. */
export function drawPose(canvas: HTMLCanvasElement, frame: PoseFrame | null) {
  const context = canvas.getContext("2d");
  if (!context) return;

  const display = { width: canvas.clientWidth, height: canvas.clientHeight };
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(display.width * ratio);
  const height = Math.round(display.height * ratio);
  // Resizing reallocates the bitmap, so only do it when the size changes.
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  if (!frame || !width || !height) return;

  // Draw in CSS pixels, at the screen's resolution.
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawSkeleton(context, buildSkeleton(frame, display));
}
