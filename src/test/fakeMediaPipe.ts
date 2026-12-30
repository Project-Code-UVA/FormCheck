// Stands in for "@mediapipe/tasks-vision":
//   vi.mock("@mediapipe/tasks-vision", () => import("<path>/test/fakeMediaPipe"));
import { vi } from "vitest";

export const detectForVideo = vi.fn();
export const close = vi.fn();
export const PoseLandmarker = { createFromOptions: vi.fn() };

export const landmarker = { detectForVideo, close };

export function resetFakeMediaPipe() {
  detectForVideo.mockReset();
  close.mockReset();
  PoseLandmarker.createFromOptions.mockReset().mockResolvedValue(landmarker);
}

const point = { x: 0.5, y: 0.25, z: -0.1, visibility: 0.9 };

export const poseResult = {
  landmarks: [[point]],
  worldLandmarks: [[point]],
};

export const emptyResult = { landmarks: [], worldLandmarks: [] };
