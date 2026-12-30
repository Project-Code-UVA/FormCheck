import { Link } from "react-router";
import { usePageTitle } from "../usePageTitle";

export function HomePage() {
  usePageTitle("FormCheck");

  return (
    <>
      <section className="intro" aria-labelledby="page-title">
        <p className="eyebrow">Move with confidence</p>
        <h1 id="page-title">Better form starts with better feedback.</h1>
        <p className="intro-copy">
          FormCheck is being built to give clear, useful exercise feedback while
          keeping video processing on your device.
        </p>
      </section>

      <section className="mvp-card" aria-labelledby="mvp-title">
        <div className="card-icon" aria-hidden="true">
          01
        </div>
        <div>
          <p className="eyebrow">First movement</p>
          <h2 id="mvp-title">
            {/* Styled to cover the card, so all of it is clickable. */}
            <Link className="card-link" to="/analysis/squat">
              Squat form
            </Link>
          </h2>
          <p className="card-copy">
            Preview your camera and check pose tracking for side-view squat
            analysis. Form feedback is not available yet.
          </p>
          <span className="card-cue" aria-hidden="true">
            View camera setup →
          </span>
        </div>
        <span className="card-badge">In development</span>
      </section>

      <p className="privacy-note">
        <span aria-hidden="true">◆</span>
        Privacy is a foundation: your camera starts only when you ask, and video
        stays on your device. It is not recorded or uploaded. Pose tracking
        sends Google usage metrics, not your video, and only after you agree.
      </p>
    </>
  );
}
