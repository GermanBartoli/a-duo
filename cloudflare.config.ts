import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "a-duo",
    compatibilityDate: "2026-12-18",
    entrypoint: "./servidor/worker.js",
    workersDev: true,
    previewUrls: false,
    assets: { runWorkerFirst: true },
    env: { ASSETS: bindings.assets(), ACCESO: bindings.secret(), HISTORIA: bindings.secret() },
    exports: { Sala: exports.durableObject({ storage: "sqlite" }) },
    observability: {
      enabled: true, redactQueryString: true,
      logs: { enabled: true, invocationLogs: false },
      traces: { enabled: true, headSamplingRate: 0.01 }
    }
  }
});
