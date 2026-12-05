import * as esbuild from "esbuild";
import fs from "fs";
import path from "path";
import crypto from "crypto";

async function buildScrapers() {
  console.log("[Mori] Compiling scrapers...");

  // Bundle src-scrapers/index.js → public/js/scrapers/bundle.js
  const result = await esbuild.build({
    entryPoints: ["src-scrapers/index.js"],
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "__MoriCoreScrapers",
    write: false,
    target: ["es2020"],
    plugins: [
      {
        name: "external-globals",
        setup(build) {
          build.onResolve({ filter: /\.\.\/(utils|modules)\/.*/ }, (args) => ({
            path: args.path,
            namespace: "mori-deps",
          }));
          build.onLoad({ filter: /.*/, namespace: "mori-deps" }, (args) => {
            if (args.path.includes("urlUtils"))
              return { contents: "module.exports = window.__moriDeps.urlUtils;", loader: "js" };
            if (args.path.includes("modules/core"))
              return { contents: "module.exports = window.__moriDeps.core;", loader: "js" };
            return { contents: "module.exports = window.__moriDeps.utils;", loader: "js" };
          });
        },
      },
    ],
  });

  const bundledCode = result.outputFiles[0].text;
  const outPath = path.resolve("public/js/scrapers/bundle.js");

  // --check: verify the committed bundle was built from the current source, write nothing
  if (process.argv.includes("--check")) {
    const committed = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
    if (committed !== bundledCode) {
      console.error("[Mori] bundle.js is out of date with src-scrapers/. Run: npm run compile:scrapers");
      process.exit(1);
    }
    console.log("[Mori] bundle.js matches src-scrapers/ ✓");
    return;
  }
  fs.writeFileSync(outPath, bundledCode, "utf8");
  console.log(`[Mori] Bundle written → ${outPath} (${(bundledCode.length / 1024).toFixed(2)} KB)`);

  // Update public/scrapers-version.json
  const versionPath = path.resolve("public/scrapers-version.json");
  if (fs.existsSync(versionPath)) {
    const meta = JSON.parse(fs.readFileSync(versionPath, "utf8"));
    const newHash = crypto.createHash("sha256").update(bundledCode).digest("hex");
    if (meta.sourceHash !== newHash) {
      meta.scraperVersion = (meta.scraperVersion || 6) + 1;
      meta.sourceHash = newHash;
      meta.updatedAt = Date.now();
      meta.changelog =
        "Fix TikTokIO API endpoint, Facebook download link parsing, and YouTube Server 2 API key";
      fs.writeFileSync(versionPath, JSON.stringify(meta, null, 2) + "\n", "utf8");
      console.log(`[Mori] Scraper version bumped to v${meta.scraperVersion} (${newHash.slice(0, 8)})`);
    } else {
      console.log(`[Mori] Scraper version v${meta.scraperVersion} unchanged (hash matches)`);
    }
  }
}

buildScrapers().catch((err) => {
  console.error(err);
  process.exit(1);
});
