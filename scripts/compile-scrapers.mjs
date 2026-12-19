import * as esbuild from "esbuild";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import os from "os";

// Ed25519 key pair for the bundle signature checked by the CLI before it runs an OTA bundle.
// The private key never enters the repo; the public key ships with the CLI package.
const PUBLIC_KEY_PATH = path.resolve("cli/bundle-signing-key.pub.pem");
const PRIVATE_KEY_PATH =
  process.env.MORI_SIGNING_KEY || path.join(os.homedir(), ".mori-signing", "bundle-ed25519.pem");

function signatureIsValid(code, sigPath) {
  if (!fs.existsSync(sigPath)) return false;
  const publicKey = crypto.createPublicKey(fs.readFileSync(PUBLIC_KEY_PATH, "utf8"));
  const sig = Buffer.from(fs.readFileSync(sigPath, "utf8").trim(), "base64");
  return crypto.verify(null, Buffer.from(code, "utf8"), publicKey, sig);
}

async function buildScrapers() {
  console.log("[Mori] Compiling scrapers...");

  // Bundle src-scrapers/index.ts → public/js/scrapers/bundle.js
  const result = await esbuild.build({
    entryPoints: ["src-scrapers/index.ts"],
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "__MoriCoreScrapers",
    write: false,
    target: ["es2020"],
    // tsconfig.json is for type-checking only; reading it would add "use strict" to the bundle
    tsconfigRaw: {},
    plugins: [
      {
        name: "external-globals",
        setup(build) {
          build.onResolve({ filter: /^@mori\// }, (args) => ({
            path: args.path,
            namespace: "mori-deps",
          }));
          build.onLoad({ filter: /.*/, namespace: "mori-deps" }, (args) => {
            if (args.path.includes("urlUtils"))
              return { contents: "module.exports = window.__moriDeps.urlUtils;", loader: "js" };
            return { contents: "module.exports = window.__moriDeps.utils;", loader: "js" };
          });
        },
      },
    ],
  });

  const bundledCode = result.outputFiles[0].text;
  const outPath = path.resolve("public/js/scrapers/bundle.js");
  const sigPath = `${outPath}.sig`;

  // --check: verify the committed bundle was built from the current source, write nothing
  if (process.argv.includes("--check")) {
    const committed = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
    if (committed !== bundledCode) {
      console.error("[Mori] bundle.js is out of date with src-scrapers/. Run: npm run compile:scrapers");
      process.exit(1);
    }
    console.log("[Mori] bundle.js matches src-scrapers/ ✓");
    if (!signatureIsValid(committed, sigPath)) {
      console.error("[Mori] bundle.js.sig is missing or invalid. Run: npm run compile:scrapers (needs the signing key)");
      process.exit(1);
    }
    console.log("[Mori] bundle.js.sig is valid ✓");
    return;
  }
  fs.writeFileSync(outPath, bundledCode, "utf8");
  console.log(`[Mori] Bundle written → ${outPath} (${(bundledCode.length / 1024).toFixed(2)} KB)`);

  if (fs.existsSync(PRIVATE_KEY_PATH)) {
    const privateKey = crypto.createPrivateKey(fs.readFileSync(PRIVATE_KEY_PATH, "utf8"));
    const sig = crypto.sign(null, Buffer.from(bundledCode, "utf8"), privateKey).toString("base64");
    fs.writeFileSync(sigPath, sig + "\n", "utf8");
    if (!signatureIsValid(bundledCode, sigPath)) {
      throw new Error("Signing key does not match cli/bundle-signing-key.pub.pem");
    }
    console.log(`[Mori] Signature written → ${sigPath}`);
  } else {
    console.warn(
      `[Mori] ⚠ No signing key at ${PRIVATE_KEY_PATH}. bundle.js.sig was NOT updated; ` +
        "CI and the CLI will reject this bundle until it is signed by the maintainer.",
    );
  }

  // Update public/scrapers-version.json
  const versionPath = path.resolve("public/scrapers-version.json");
  if (fs.existsSync(versionPath)) {
    const meta = JSON.parse(fs.readFileSync(versionPath, "utf8"));
    const newHash = crypto.createHash("sha256").update(bundledCode).digest("hex");
    if (meta.sourceHash !== newHash) {
      // Changelog comes from the command line: npm run compile:scrapers -- "Fix X and Y"
      const changelog = process.argv.slice(2).filter((a) => !a.startsWith("--")).join(" ").trim();
      if (!changelog) {
        console.warn('[Mori] ⚠ No changelog given. Pass one: npm run compile:scrapers -- "Fix X and Y"');
      }
      meta.scraperVersion = (meta.scraperVersion || 0) + 1;
      meta.sourceHash = newHash;
      meta.updatedAt = Date.now();
      meta.changelog = changelog;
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
