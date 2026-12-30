import type { AngleMeasurement, BodySide } from "../../contracts/analysis";

interface AngleReadoutProps {
  angles: readonly { label: string; measurement: AngleMeasurement | null }[];
  side: BodySide | null;
}

const sideNames: Record<BodySide, string> = {
  left: "Your left",
  right: "Your right",
};

function formatAngle(measurement: AngleMeasurement | null) {
  return measurement?.status === "available"
    ? `${Math.round(measurement.degrees)}°`
    : null;
}

/** Deliberately not a live region: the numbers change many times a second. */
export function AngleReadout({ angles, side }: AngleReadoutProps) {
  const rows = [
    ...angles.map(({ label, measurement }) => ({
      label,
      value: formatAngle(measurement),
    })),
    { label: "Side analyzed", value: side && sideNames[side] },
  ];

  return (
    <dl className="angle-readout">
      {rows.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={value ? undefined : "angle-unavailable"}>
            {value ?? "Unavailable"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
