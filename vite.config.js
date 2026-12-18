import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [cloudflare()],
  define: { __EDICION__: JSON.stringify(process.env.GITHUB_SHA || process.env.npm_package_version || "local") },
  server: { host: "127.0.0.1", port: 5196, strictPort: true }
});
