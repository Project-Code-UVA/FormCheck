import type { ImageSize } from "../../../contracts/pose";

export interface Point2D {
  x: number;
  y: number;
}

/** Segments shorter than this have no meaningful direction. */
const MIN_SEGMENT_LENGTH = 1e-9;

/**
 * Converts normalized image coordinates to source pixels, which restores the
 * image's aspect ratio. Null if the point or the image size is invalid.
 */
export function toPixelPoint(
  { x, y }: Point2D,
  { width, height }: ImageSize,
): Point2D | null {
  const point = { x: x * width, y: y * height };
  const valid =
    width > 0 &&
    height > 0 &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y);
  return valid ? point : null;
}

/**
 * How far the segment from `from` to `to` rises above horizontal, from -90 to
 * 90 degrees, whichever way it faces. Image coordinates, so y points down.
 */
export function elevationDegrees(from: Point2D, to: Point2D): number | null {
  const run = Math.abs(to.x - from.x);
  const rise = from.y - to.y;
  const length = Math.hypot(run, rise);
  if (!Number.isFinite(length) || length < MIN_SEGMENT_LENGTH) return null;
  return (Math.atan2(rise, run) * 180) / Math.PI;
}

/**
 * The included angle at `vertex` between the segments to `first` and `last`,
 * from 0 to 180 degrees. Null if a segment has no length or a coordinate is not
 * finite. Points must share one unit on both axes.
 */
export function angleAtDegrees(
  first: Point2D,
  vertex: Point2D,
  last: Point2D,
): number | null {
  const ax = first.x - vertex.x;
  const ay = first.y - vertex.y;
  const bx = last.x - vertex.x;
  const by = last.y - vertex.y;
  const lengths = [Math.hypot(ax, ay), Math.hypot(bx, by)];
  if (
    !lengths.every(
      (length) => Number.isFinite(length) && length >= MIN_SEGMENT_LENGTH,
    )
  ) {
    return null;
  }

  // Stays accurate near 0 and 180 degrees, where an arccosine does not.
  const radians = Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by);
  return (radians * 180) / Math.PI;
}
