import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const poseModelDir = "./src/features/pose-estimation/model";
const poseModelSha256 =
  "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

/** Verifies the committed model and ships third-party licenses with the build. */
function poseAssets(): Plugin {
  return {
    name: "pose-assets",
    apply: "build",
    buildStart() {
      const model = read(`${poseModelDir}/pose_landmarker_lite.task`);
      const actual = createHash("sha256").update(model).digest("hex");
      if (actual !== poseModelSha256) {
        this.error(`Unexpected pose model SHA-256: ${actual}`);
      }
    },
    generateBundle() {
      const sdk = "./node_modules/@mediapipe/tasks-vision";
      for (const [fileName, path] of [
        ["licenses/mediapipe-LICENSE.txt", `${sdk}/LICENSE`],
        ["licenses/mediapipe-NOTICE.txt", `${sdk}/NOTICE`],
        ["licenses/pose-landmarker-model.txt", `${poseModelDir}/README.md`],
      ]) {
        this.emitFile({ type: "asset", fileName, source: read(path) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), poseAssets()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
