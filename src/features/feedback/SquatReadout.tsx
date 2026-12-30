import type {
  AngleMeasurement,
  BodySide,
  ExerciseAnalysisResult,
} from "../../contracts/analysis";
import type {
  HipDepth,
  SquatMeasurements,
  SquatPosition,
} from "../exercise-analysis/squat/squatAnalyzer";

type SquatAnalysis = ExerciseAnalysisResult<SquatMeasurements>;

const sideNames: Record<BodySide, string> = {
  left: "Your left",
  right: "Your right",
};

const positionNames: Record<SquatPosition, string | null> = {
  standing: "Standing",
  "partially-lowered": "Partially lowered",
  lowered: "Lowered",
  unavailable: null,
};

const depthNames: Record<HipDepth, string | null> = {
  "above-knee": "Hip above knee",
  "level-with-knee": "Hip about level",
  "below-knee": "Hip below knee",
  "not-applicable": "When lowered",
  unavailable: null,
};

const unavailableMessages = {
  "no-pose-detected": "Move into the camera frame.",
  "insufficient-landmarks":
    "Tracking is unreliable. Adjust your position or lighting.",
};

function formatAngle(measurement: AngleMeasurement | undefined) {
  return measurement?.status === "available"
    ? `${Math.round(measurement.degrees)}°`
    : null;
}

function describe(analysis: SquatAnalysis | null) {
  if (!analysis) return [];
  return analysis.status === "complete"
    ? analysis.findings.map(({ message }) => message)
    : [unavailableMessages[analysis.reason]];
}

export function SquatReadout({ analysis }: { analysis: SquatAnalysis | null }) {
  const measurements =
    analysis?.status === "complete" ? analysis.measurements : null;
  const rows = [
    { label: "Knee angle", value: formatAngle(measurements?.knee), large: true },
    { label: "Hip angle", value: formatAngle(measurements?.hip), large: true },
    {
      label: "Side analyzed",
      value: measurements?.side && sideNames[measurements.side],
    },
    {
      label: "Position",
      value: measurements && positionNames[measurements.position],
    },
    {
      label: "Relative depth",
      value: measurements && depthNames[measurements.depth],
    },
  ];

  return (
    <>
      {/* Only the descriptions are live: they change with the category, while
          the numbers change many times a second. Not atomic, so only a changed
          sentence is read. */}
      <div className="squat-feedback" aria-live="polite">
        {describe(analysis).map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
      <dl className="squat-readout">
        {rows.map(({ label, value, large }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd
              className={
                value ? (large ? "readout-angle" : undefined) : "readout-empty"
              }
            >
              {value ?? "Unavailable"}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
