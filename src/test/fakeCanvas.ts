import { vi } from "vitest";

type XY = readonly [number, number];

/**
 * Records what is on the canvas: clearing empties the record. Undo with
 * `uninstall`.
 */
export function installFakeCanvas(initialSize = { width: 640, height: 480 }) {
  let size = initialSize;
  let start: XY = [0, 0];
  const lines = new Map<string, readonly [XY, XY]>();
  const dots: XY[] = [];
  const observers = new Set<() => void>();
  const setTransform = vi.fn();

  const context = {
    setTransform,
    clearRect() {
      lines.clear();
      dots.length = 0;
    },
    beginPath() {},
    moveTo(x: number, y: number) {
      start = [x, y];
    },
    lineTo(x: number, y: number) {
      // Keyed, because each line is stroked twice: edge, then colour.
      lines.set(`${start} ${x},${y}`, [start, [x, y]]);
    },
    arc(x: number, y: number) {
      dots.push([x, y]);
    },
    stroke() {},
    fill() {},
  };

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  Object.defineProperties(HTMLCanvasElement.prototype, {
    clientWidth: { configurable: true, get: () => size.width },
    clientHeight: { configurable: true, get: () => size.height },
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly notify: () => void;
      constructor(notify: () => void) {
        this.notify = notify;
      }
      observe() {
        observers.add(this.notify);
      }
      disconnect() {
        observers.delete(this.notify);
      }
    },
  );

  return {
    setTransform,
    /** Forgets what was drawn, to see whether anything draws again. */
    erase: () => context.clearRect(),
    get lines() {
      return [...lines.values()];
    },
    get dots() {
      return [...dots];
    },
    get observing() {
      return observers.size;
    },
    resize(next: { width: number; height: number }) {
      size = next;
      observers.forEach((notify) => notify());
    },
    uninstall() {
      Reflect.deleteProperty(HTMLCanvasElement.prototype, "clientWidth");
      Reflect.deleteProperty(HTMLCanvasElement.prototype, "clientHeight");
      vi.unstubAllGlobals();
    },
  };
}
