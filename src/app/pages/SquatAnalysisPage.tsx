import { useRef, useState } from "react";
import { Link } from "react-router";
import { SquatReadout } from "../../features/feedback/SquatReadout";
import type { PoseTrackingState } from "../../features/pose-estimation/poseTracker";
import { PoseOverlay } from "../../features/pose-overlay/PoseOverlay";
import { usePoseTracking } from "../../features/pose-estimation/usePoseTracking";
import { CameraPreview } from "../../features/video-capture/CameraPreview";
import type {
  CameraFailureReason,
  CameraState,
} from "../../features/video-capture/cameraController";
import { useCamera } from "../../features/video-capture/useCamera";
import { usePageTitle } from "../usePageTitle";
import { useSquatAnalysis } from "../useSquatAnalysis";

const failureMessages: Record<CameraFailureReason, string> = {
  unsupported:
    "This browser cannot access the camera. Use an up-to-date browser over HTTPS or localhost.",
  "permission-denied":
    "Camera access was blocked. Allow camera access in your browser or system settings, then try again.",
  "no-camera": "No camera was found. Connect a camera, then try again.",
  "camera-unreadable":
    "The camera could not be started. Close other apps that may be using it, then try again.",
  interrupted:
    "The camera stopped unexpectedly. Check that it is still connected, then try again.",
  unknown: "Something went wrong while starting the camera. Try again.",
};

function describeCamera(state: CameraState, agreed: boolean) {
  switch (state.status) {
    case "idle":
      return agreed
        ? "Camera is off. It starts only when you choose Start analysis."
        : "Camera is off. Agree to the metrics notice to enable Start analysis.";
    case "requesting":
      return "Starting the camera. Allow access if your browser asks.";
    case "active":
      return "Camera is on.";
    case "error":
      return failureMessages[state.reason];
  }
}

const trackingFailureMessages = {
  unsupported:
    "This browser does not support pose tracking. Use a current version of Chrome, Edge, Safari, or Firefox.",
  "load-failed":
    "Pose tracking could not be loaded. Stop and start analysis to try again.",
  // A stalled load blocks later ones, so only a reload is sure to help.
  "load-timeout":
    "Pose tracking is taking too long to load. Check your connection, then reload the page to try again.",
  "inference-failed":
    "Pose tracking failed. Stop and start analysis to try again.",
};

function describeTracking(tracking: PoseTrackingState) {
  switch (tracking.status) {
    case "loading":
      return "Loading the pose model…";
    case "running":
      if (!tracking.result) return "Looking for a pose…";
      return tracking.result.status === "detected"
        ? "Pose detected."
        : "No pose detected.";
    case "interrupted":
      return "Waiting for video from your camera. If it does not return, stop and start analysis.";
    case "error":
      return trackingFailureMessages[tracking.reason];
  }
}

interface ConsentNoticeProps {
  agreed: boolean;
  /** Consent cannot be changed while a session is running. */
  locked: boolean;
  onChange: (agreed: boolean) => void;
}

function ConsentNotice({ agreed, locked, onChange }: ConsentNoticeProps) {
  return (
    <div className="consent">
      <p id="privacy-disclosure">
        Your video and pose data are processed on this device and are not
        recorded or uploaded. Pose tracking uses Google&rsquo;s MediaPipe, which
        sends Google metrics about its performance and use: the SDK version,
        task type and settings, frame counts, and timing. As with any web
        request, Google also receives your IP address, browser details, and this
        site&rsquo;s address. See the{" "}
        <a
          href="https://policies.google.com/privacy"
          target="_blank"
          rel="noreferrer"
        >
          Google Privacy Policy
        </a>
        .
      </p>
      <label>
        <input
          type="checkbox"
          checked={agreed}
          disabled={locked}
          onChange={(event) => onChange(event.target.checked)}
        />
        I agree to MediaPipe sending these metrics to Google.
      </label>
    </div>
  );
}

export function SquatAnalysisPage() {
  usePageTitle("Squat analysis · FormCheck");
  const { state, start, stop } = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const tracking = usePoseTracking(
    videoRef,
    state.status === "active" ? state.stream : null,
  );
  // Deliberately not stored: each visit starts without consent.
  const [agreed, setAgreed] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const poseResult = tracking?.status === "running" ? tracking.result : null;
  const poseFrame =
    poseResult?.status === "detected" ? poseResult.frame : null;
  const analysis = useSquatAnalysis(poseResult);
  const isRunning =
    state.status === "requesting" || state.status === "active";
  const canStart = agreed && !isRunning;
  const hasError = state.status === "error" || tracking?.status === "error";
  const consentNotice = (
    <ConsentNotice agreed={agreed} locked={isRunning} onChange={setAgreed} />
  );

  return (
    <>
      <div className="analysis-intro">
        <Link className="back-link" to="/">
          <span aria-hidden="true">←</span> Back to home
        </Link>
        <p className="eyebrow">Squat analysis</p>
        <h1>Side-view bodyweight squat</h1>
      </div>

      <div className="analysis-layout">
        <section className="analysis-stage" aria-labelledby="camera-title">
          <h2 id="camera-title" className="visually-hidden">
            Camera
          </h2>
          {state.status === "active" ? (
            <div className="camera-stage">
              <CameraPreview stream={state.stream} videoRef={videoRef} />
              {showSkeleton && <PoseOverlay frame={poseFrame} />}
              <label className="skeleton-toggle">
                <input
                  type="checkbox"
                  checked={showSkeleton}
                  onChange={(event) => setShowSkeleton(event.target.checked)}
                />
                Show skeleton
              </label>
            </div>
          ) : (
            <div className="camera-placeholder">
              <p>
                {state.status === "requesting"
                  ? "Waiting for your camera…"
                  : "Your live camera preview will appear here."}
              </p>
            </div>
          )}
          {/* Above Start so it is read first; below once running, so that Stop
              stays on screen. */}
          {!isRunning && consentNotice}
          <div className="session-controls">
            {/* aria-disabled, unlike disabled, keeps keyboard focus in place. */}
            <button
              type="button"
              className="primary-button"
              aria-disabled={!canStart}
              aria-describedby="privacy-disclosure"
              onClick={() => {
                if (canStart) void start();
              }}
            >
              {state.status === "error" ? "Try again" : "Start analysis"}
            </button>
            <button
              type="button"
              className="secondary-button"
              aria-disabled={!isRunning}
              onClick={() => {
                // aria-disabled does not block clicks by itself.
                if (isRunning) stop();
              }}
            >
              Stop analysis
            </button>
            <p role="status" className={hasError ? "camera-error" : undefined}>
              {describeCamera(state, agreed)}
              {tracking && ` ${describeTracking(tracking)}`}
            </p>
          </div>
          {isRunning && consentNotice}
        </section>

        <div className="analysis-sidebar">
          {/* First, so it stays in view while squatting away from the screen. */}
          <section className="panel" aria-labelledby="measurements-title">
            <h2 id="measurements-title">Measurements</h2>
            <SquatReadout analysis={analysis} />
            <p>
              Estimated 2D angles as the camera sees them; 180° is a straight
              joint. Position and depth are approximate descriptions, not a
              judgment of your squat or a clinical measurement.
            </p>
          </section>

          <section className="panel" aria-labelledby="setup-title">
            <h2 id="setup-title">Set up your camera</h2>
            <ul>
              <li>Stand side-on to the camera, with one person in view.</li>
              <li>
                Keep your entire body, head to feet, visible through the whole
                squat.
              </li>
              <li>Stay within about 4 metres (13 feet) of the camera.</li>
              <li>Keep the camera still, level, and about hip height.</li>
              <li>
                Use even, adequate lighting and avoid a bright window behind
                you.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
