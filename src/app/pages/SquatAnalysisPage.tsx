import { useRef } from "react";
import { Link } from "react-router";
import { CameraPreview } from "../../features/video-capture/CameraPreview";
import type {
  CameraFailureReason,
  CameraState,
} from "../../features/video-capture/cameraController";
import { useCamera } from "../../features/video-capture/useCamera";
import { usePageTitle } from "../usePageTitle";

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

function describeCamera(state: CameraState) {
  switch (state.status) {
    case "idle":
      return "Camera is off. It starts only when you choose Start analysis.";
    case "requesting":
      return "Starting the camera. Allow access if your browser asks.";
    case "active":
      return "Camera is on. Video stays on your device and is not recorded. Pose analysis is not available yet.";
    case "error":
      return failureMessages[state.reason];
  }
}

export function SquatAnalysisPage() {
  usePageTitle("Squat analysis · FormCheck");
  const { state, start, stop } = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const isRunning =
    state.status === "requesting" || state.status === "active";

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
            <CameraPreview stream={state.stream} videoRef={videoRef} />
          ) : (
            <div className="camera-placeholder">
              <p>
                {state.status === "requesting"
                  ? "Waiting for your camera…"
                  : "Your live camera preview will appear here."}
              </p>
            </div>
          )}
          <div className="session-controls">
            {/* aria-disabled, unlike disabled, keeps keyboard focus in place. */}
            <button
              type="button"
              className="primary-button"
              aria-disabled={isRunning}
              onClick={() => void start()}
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
            <p
              role="status"
              className={state.status === "error" ? "camera-error" : undefined}
            >
              {describeCamera(state)}
            </p>
          </div>
        </section>

        <div className="analysis-sidebar">
          <section className="panel" aria-labelledby="setup-title">
            <h2 id="setup-title">Set up your camera</h2>
            <ul>
              <li>Stand side-on to the camera, with one person in view.</li>
              <li>
                Keep your entire body, head to feet, visible through the whole
                squat.
              </li>
              <li>Keep the camera still and level.</li>
              <li>
                Use even, adequate lighting and avoid a bright window behind
                you.
              </li>
            </ul>
          </section>

          <section className="panel" aria-labelledby="results-title">
            <h2 id="results-title">Results</h2>
            <p>
              Measurements and feedback will appear here once analysis is
              available.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
