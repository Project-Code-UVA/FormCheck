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

// A whole body, every landmark reliable and at a different position.
const body = Array.from({ length: 33 }, (_, index) => ({
  x: 0.3 + index * 0.01,
  y: 0.1 + index * 0.025,
  z: -0.1,
  visibility: 0.9,
}));

export const poseResult = {
  landmarks: [body],
  worldLandmarks: [body],
};

export const emptyResult = { landmarks: [], worldLandmarks: [] };
