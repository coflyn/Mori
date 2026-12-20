import * as esbuild from "esbuild";
import fs from "fs";
import path from "path";

// Assembles www/ (Capacitor webDir, gitignored): public/ without the JS source, plus the bundled entry points
const SRC = "public";
const OUT = "www";
// JS loaded by path at runtime rather than imported, so it must ship as is
const RUNTIME_JS = ["js/vendor/", "js/scrapers/bundle.js"];

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(SRC, src).split(path.sep).join("/");
    if (rel === "dist" || rel.startsWith("dist/") || rel.endsWith(".DS_Store")) return false;
    if (rel === "js" || !rel.startsWith("js/")) return true;
    return RUNTIME_JS.some((keep) => rel.startsWith(keep) || keep.startsWith(rel + "/"));
  },
});

await esbuild.build({
  entryPoints: [`${SRC}/js/app.ts`, `${SRC}/js/share.ts`],
  outdir: `${OUT}/dist`,
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  target: ["es2020"],
  logLevel: "info",
});
