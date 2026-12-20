import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(rootDir, "dist-cf");

function copyDirContents(srcDir, destDir) {
  if (!existsSync(srcDir)) return;
  mkdirSync(destDir, { recursive: true });
  cpSync(srcDir, destDir, {
    recursive: true,
    force: true,
    filter: (src) => !path.basename(src).endsWith(".map"),
  });
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// 1. Copy public frontend & service worker files
copyDirContents(path.join(rootDir, "public"), outDir);

// 2. Copy Scramjet & libcurl WASM/JS bundles so Cloudflare serves them from edge with zero origin hits
const { scramjetPath } = await import("@mercuryworkshop/scramjet/path");
copyDirContents(scramjetPath, path.join(outDir, "lib", "core"));
copyDirContents(
  path.dirname(require.resolve("@mercuryworkshop/scramjet-controller")),
  path.join(outDir, "files", "ctrl")
);
copyDirContents(
  path.dirname(require.resolve("@mercuryworkshop/scramjet-utils")),
  path.join(outDir, "files", "utils")
);
copyDirContents(
  path.dirname(require.resolve("@mercuryworkshop/libcurl-transport")),
  path.join(outDir, "files", "net")
);
copyDirContents(
  path.dirname(require.resolve("libcurl.js")),
  path.join(outDir, "files", "wasm")
);

console.log("Prepared Cloudflare Workers static assets in dist-cf/");
