import type {
  ImageSize,
  PoseFrame,
  PoseLandmarkName,
} from "../../contracts/pose";
import { isReliableLandmark } from "../pose-estimation/landmarkReliability";

/** Body segments only: face and finger landmarks are deliberately left out. */
const connections: readonly (readonly [PoseLandmarkName, PoseLandmarkName])[] =
  [
    ["left_shoulder", "right_shoulder"],
    ["left_hip", "right_hip"],
    ["left_shoulder", "left_hip"],
    ["right_shoulder", "right_hip"],
    ["left_shoulder", "left_elbow"],
    ["left_elbow", "left_wrist"],
    ["right_shoulder", "right_elbow"],
    ["right_elbow", "right_wrist"],
    ["left_hip", "left_knee"],
    ["left_knee", "left_ankle"],
    ["right_hip", "right_knee"],
    ["right_knee", "right_ankle"],
    ["left_ankle", "left_heel"],
    ["left_heel", "left_foot_index"],
    ["left_ankle", "left_foot_index"],
    ["right_ankle", "right_heel"],
    ["right_heel", "right_foot_index"],
    ["right_ankle", "right_foot_index"],
  ];

const joints = new Set(connections.flat());

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

export interface Skeleton {
  joints: Point[];
  bones: (readonly [Point, Point])[];
}

/** Where `object-fit: contain` places the source inside a centred display box. */
export function containedRect(source: ImageSize, display: ImageSize): Rect {
  const scale = Math.min(
    display.width / source.width,
    display.height / source.height,
  );
  const width = source.width * scale;
  const height = source.height * scale;
  return {
    x: (display.width - width) / 2,
    y: (display.height - height) / 2,
    width,
    height,
  };
}

/** The drawable parts of a pose, in the display box's coordinates. */
export function buildSkeleton(frame: PoseFrame, display: ImageSize): Skeleton {
  const content = containedRect(frame.imageSize, display);
  const points = new Map<PoseLandmarkName, Point>();

  for (const landmark of frame.landmarks) {
    if (joints.has(landmark.name) && isReliableLandmark(landmark)) {
      points.set(landmark.name, {
        x: content.x + landmark.x * content.width,
        y: content.y + landmark.y * content.height,
      });
    }
  }

  const bones: Skeleton["bones"] = [];
  for (const [from, to] of connections) {
    const start = points.get(from);
    const end = points.get(to);
    if (start && end) bones.push([start, end]);
  }

  return { joints: [...points.values()], bones };
}
