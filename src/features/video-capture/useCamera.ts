import { useEffect, useState, useSyncExternalStore } from "react";
import { createCameraController } from "./cameraController";

/** Camera state and controls. The camera is released on unmount. */
export function useCamera() {
  const [controller] = useState(createCameraController);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);

  useEffect(() => {
    // Covers leaving the document, where React does not unmount.
    window.addEventListener("pagehide", controller.stop);
    return () => {
      window.removeEventListener("pagehide", controller.stop);
      controller.stop();
    };
  }, [controller]);

  return { state, start: controller.start, stop: controller.stop };
}
