import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".netlify/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated or vendored files, and the archive of old backups.
    "public/sw.js",
    "public/pdf.worker.min.mjs",
    "_archive/**",
    // The desktop app's own dependencies, staged server and installers.
    "desktop/node_modules/**",
    "desktop/.stage/**",
    "desktop/dist/**",
  ]),
  {
    // The Electron main process, preload and build hooks are plain CommonJS.
    files: ["desktop/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
]);

export default eslintConfig;
