export type PoseLandmarkName =
  | "nose"
  | "left_eye_inner"
  | "left_eye"
  | "left_eye_outer"
  | "right_eye_inner"
  | "right_eye"
  | "right_eye_outer"
  | "left_ear"
  | "right_ear"
  | "mouth_left"
  | "mouth_right"
  | "left_shoulder"
  | "right_shoulder"
  | "left_elbow"
  | "right_elbow"
  | "left_wrist"
  | "right_wrist"
  | "left_pinky"
  | "right_pinky"
  | "left_index"
  | "right_index"
  | "left_thumb"
  | "right_thumb"
  | "left_hip"
  | "right_hip"
  | "left_knee"
  | "right_knee"
  | "left_ankle"
  | "right_ankle"
  | "left_heel"
  | "right_heel"
  | "left_foot_index"
  | "right_foot_index";

export interface ImageSize {
  /** Width of the original source image in pixels. */
  width: number;
  /** Height of the original source image in pixels. */
  height: number;
}

export interface ImageFrame {
  source: CanvasImageSource;
  imageSize: ImageSize;
  /** Monotonic elapsed milliseconds from the beginning of the media stream. */
  timestampMs: number;
}

export interface PoseLandmark {
  /** Canonical snake_case name, independent of the pose provider. */
  name: PoseLandmarkName;
  /** Normalized source-image coordinates: origin top-left, x right, y down. */
  x: number;
  y: number;
  /** Relative depth in source-image width units; positive is farther from camera. */
  z: number;
  /** Optional landmark-presence confidence in [0, 1], not a calibrated probability. */
  confidence?: number;
}

export interface PoseFrame {
  /** Preserve the dimensions used to normalize x/y for aspect-correct analysis. */
  imageSize: ImageSize;
  /** The input ImageFrame timestamp, in the same stream-relative time base. */
  timestampMs: number;
  landmarks: readonly PoseLandmark[];
}

export type PoseDetectionResult =
  | { status: "detected"; frame: PoseFrame }
  | { status: "no-pose-detected"; timestampMs: number };

export interface PoseEstimator {
  initialize(): Promise<void>;
  estimate(frame: ImageFrame): Promise<PoseDetectionResult>;
  dispose(): Promise<void>;
}
