export function App() {
  return (
    <main className="app-shell">
      <header className="app-header">
        <a className="wordmark" href="/" aria-label="FormCheck home">
          <span className="wordmark-mark" aria-hidden="true">
            F
          </span>
          FormCheck
        </a>
        <span className="status-pill">Foundation in progress</span>
      </header>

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
          <h2 id="mvp-title">Squat form</h2>
          <p className="card-copy">
            The squat is the first exercise planned for the MVP. Pose analysis
            and video capture are not connected yet.
          </p>
        </div>
        <span className="coming-soon">Coming later</span>
      </section>

      <p className="privacy-note">
        <span aria-hidden="true">◆</span>
        Privacy is a foundation: this scaffold does not request camera access or
        send video anywhere.
      </p>
    </main>
  );
}
