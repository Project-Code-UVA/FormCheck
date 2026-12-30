import { describe, expect, it } from "vitest";
import {
  angleAtDegrees,
  elevationDegrees,
  toPixelPoint,
  type Point2D,
} from "./angle";

const vertex = { x: 0, y: 0 };
const east = { x: 1, y: 0 };

const atDegrees = (degrees: number, length = 1): Point2D => ({
  x: length * Math.cos((degrees * Math.PI) / 180),
  y: length * Math.sin((degrees * Math.PI) / 180),
});

describe("angleAtDegrees", () => {
  it.each([0, 1, 30, 45, 90, 135, 179, 180])(
    "measures a %s degree angle",
    (degrees) => {
      expect(angleAtDegrees(east, vertex, atDegrees(degrees, 5))).toBeCloseTo(
        degrees,
        10,
      );
    },
  );

  it("gives the included angle whichever way the joint bends", () => {
    expect(angleAtDegrees(east, vertex, atDegrees(-60))).toBeCloseTo(60, 10);
    expect(angleAtDegrees(atDegrees(-60), vertex, east)).toBeCloseTo(60, 10);
    expect(angleAtDegrees(east, vertex, atDegrees(300))).toBeCloseTo(60, 10);
  });

  it.each([
    ["translated", 250, -40, 1],
    ["scaled up", 0, 0, 1000],
    ["scaled down and translated", 5, 5, 0.001],
  ])("is unchanged when the points are %s", (_case, dx, dy, scale) => {
    const move = ({ x, y }: Point2D) => ({
      x: x * scale + dx,
      y: y * scale + dy,
    });

    expect(
      angleAtDegrees(move(east), move(vertex), move(atDegrees(70, 3))),
    ).toBeCloseTo(70, 8);
  });

  it.each([
    ["the first point is on the joint", vertex, vertex, east],
    ["the last point is on the joint", east, vertex, vertex],
    ["all points coincide", vertex, vertex, vertex],
    ["a coordinate is NaN", { x: Number.NaN, y: 0 }, vertex, east],
    ["a coordinate is infinite", east, vertex, { x: 0, y: Infinity }],
  ])("is undefined when %s", (_case, first, joint, last) => {
    expect(angleAtDegrees(first, joint, last)).toBeNull();
  });
});

describe("elevationDegrees", () => {
  it.each([
    ["level, facing right", { x: 1, y: 0 }, 0],
    ["level, facing left", { x: -1, y: 0 }, 0],
    ["straight up", { x: 0, y: -1 }, 90],
    ["straight down", { x: 0, y: 1 }, -90],
    ["up and to the right", { x: 1, y: -1 }, 45],
    ["up and to the left", { x: -1, y: -1 }, 45],
    ["down and to the left", { x: -1, y: 1 }, -45],
  ])("measures a segment that is %s", (_case, to, expected) => {
    expect(elevationDegrees(vertex, to)).toBeCloseTo(expected, 10);
  });

  it("is undefined for a segment with no length or an invalid point", () => {
    expect(elevationDegrees(east, east)).toBeNull();
    expect(elevationDegrees(vertex, { x: Number.NaN, y: 0 })).toBeNull();
  });
});

describe("toPixelPoint", () => {
  const point = { x: 0.5, y: 0.25 };

  it.each([
    [
      "landscape",
      { width: 1280, height: 720 },
      { x: 640, y: 180 },
    ],
    [
      "portrait",
      { width: 720, height: 1280 },
      { x: 360, y: 320 },
    ],
  ])("scales each axis by a %s image", (_case, size, expected) => {
    expect(toPixelPoint(point, size)).toEqual(expected);
  });

  it.each([
    ["a zero width", point, { width: 0, height: 480 }],
    ["a negative height", point, { width: 640, height: -1 }],
    ["a NaN size", point, { width: Number.NaN, height: 480 }],
    ["an infinite size", point, { width: 640, height: Infinity }],
    ["a NaN coordinate", { x: Number.NaN, y: 0 }, { width: 640, height: 480 }],
  ])("rejects %s", (_case, input, size) => {
    expect(toPixelPoint(input, size)).toBeNull();
  });
});
