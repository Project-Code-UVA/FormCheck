import { Link } from "react-router";
import { usePageTitle } from "../usePageTitle";

export function SquatAnalysisPage() {
  usePageTitle("Squat analysis · FormCheck");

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
          <div className="camera-placeholder">
            <p>Your live camera preview will appear here.</p>
          </div>
          <div className="session-controls">
            <button
              type="button"
              className="primary-button"
              disabled
              aria-describedby="start-unavailable"
            >
              Start analysis
            </button>
            <p id="start-unavailable">
              Not available yet: camera capture has not been built. This page
              does not request camera access.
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
