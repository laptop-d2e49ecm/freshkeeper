import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const root = process.cwd();
const tmpDir = path.join(root, ".mobile-tmp");
const apiSrc = path.join(root, "src", "app", "api");
const apiBak = path.join(tmpDir, "api");
const mwSrc = path.join(root, "src", "middleware.ts");
const mwBak = path.join(tmpDir, "middleware.ts");
const nextCache = path.join(root, ".next");

const apiOrigin =
  process.env.NEXT_PUBLIC_API_ORIGIN || "https://freshkeeper-qnd6.netlify.app";

fs.mkdirSync(tmpDir, { recursive: true });

if (fs.existsSync(apiSrc)) {
  fs.renameSync(apiSrc, apiBak);
}
if (fs.existsSync(mwSrc)) {
  fs.renameSync(mwSrc, mwBak);
}
if (fs.existsSync(nextCache)) {
  fs.rmSync(nextCache, { recursive: true, force: true });
}

try {
  console.log(`[build-mobile] Exporting static frontend for Android (API: ${apiOrigin})...`);
  execSync("npx next build", {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      CAPACITOR_BUILD: "1",
      NEXT_PUBLIC_API_ORIGIN: apiOrigin,
    },
  });
  console.log("[build-mobile] Static export complete -> ./out");
} finally {
  if (fs.existsSync(apiBak)) {
    fs.renameSync(apiBak, apiSrc);
  }
  if (fs.existsSync(mwBak)) {
    fs.renameSync(mwBak, mwSrc);
  }
  if (fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
