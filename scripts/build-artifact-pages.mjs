#!/usr/bin/env node
/** Static HTML for essay & quote artifacts (no client-side registry fetch required). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  escapeHtml,
  essayAiDisclosureHtml,
  formatArtifactDate,
  proseHtmlFromText,
} from "./artifact-prose.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REGISTRY_PATH = path.join(ROOT, "artifacts/registry.json");

function readBody(bodyPath) {
  const rel = bodyPath.replace(/^\//, "");
  const filePath = path.join(ROOT, rel);
  return fs.readFileSync(filePath, "utf-8");
}

function sortArtifacts(artifacts) {
  const sortKey = (a) => {
    const variantTimes = (a.variants || []).map((v) => Date.parse(v.published_at || 0));
    const t = Date.parse(a.published_at || 0);
    return Math.max(t, ...variantTimes, 0);
  };
  return [...(artifacts || [])].sort((a, b) => sortKey(b) - sortKey(a));
}

function hrefForArtifact(artifact) {
  if (artifact?.page_href) return String(artifact.page_href);
  return `/artifacts/${artifact.id}/`;
}

function artifactNavHtml(sorted, currentId) {
  const idx = sorted.findIndex(
    (a) => a.id === currentId || a.id?.toLowerCase() === currentId?.toLowerCase(),
  );
  if (idx === -1) return "";
  const prev = idx > 0 ? sorted[idx - 1] : null;
  const next = idx < sorted.length - 1 ? sorted[idx + 1] : null;
  if (!prev && !next) return "";

  const prevBtn = prev
    ? `<a class="artifact-nav__btn" href="${escapeHtml(hrefForArtifact(prev))}" rel="prev" aria-label="Previous artifact: ${escapeHtml(prev.title || prev.id)}">← Prev</a>`
    : `<span class="artifact-nav__btn is-disabled" aria-disabled="true">← Prev</span>`;
  const nextBtn = next
    ? `<a class="artifact-nav__btn" href="${escapeHtml(hrefForArtifact(next))}" rel="next" aria-label="Next artifact: ${escapeHtml(next.title || next.id)}">Next →</a>`
    : `<span class="artifact-nav__btn is-disabled" aria-disabled="true">Next →</span>`;

  const hint = [];
  if (prev) hint.push(escapeHtml(prev.title || prev.id));
  if (next) hint.push(escapeHtml(next.title || next.id));
  const sub =
    hint.length === 2
      ? `<span class="artifact-nav__hint">${hint[0]} · ${hint[1]}</span>`
      : hint.length === 1
        ? `<span class="artifact-nav__hint">${hint[0]}</span>`
        : "";

  return `<nav class="artifact-nav" aria-label="Other artifacts">
            ${prevBtn}
            ${sub}
            ${nextBtn}
          </nav>`;
}

function essayPageHtml(artifact, bodyText, sortedArtifacts) {
  const title = artifact.title || "Essay";
  const typeLabel = String(artifact.type || "essay").toUpperCase();
  const isQuote = artifact.type === "quote";
  const listed = formatArtifactDate(artifact.published_at);
  const article = proseHtmlFromText(bodyText, true) || "<p>—</p>";
  const disclosure = essayAiDisclosureHtml(artifact.ai_disclosure);
  const quoteClass = isQuote ? " artifact-quote" : "";
  const ariaLabel = isQuote ? "Quote" : "Essay";
  const navHtml = artifactNavHtml(sortedArtifacts, artifact.id);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="Cache-Control" content="no-cache" />
    <meta name="description" content="${escapeHtml(title)}" />
    <title>${escapeHtml(title)} · Ally Sky Project</title>
    <link rel="canonical" href="https://allyskyproject.com/artifacts/${escapeHtml(artifact.id)}/" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Source+Code+Pro:ital,wght@0,500;0,800;1,800&display=block"
      rel="stylesheet"
    />
    <link rel="stylesheet" href="/css/beacon.css" />
    <link rel="stylesheet" href="/css/wordmark.css" />
    <link rel="stylesheet" href="/css/site-nav.css" />
    <link rel="stylesheet" href="/css/site-footer.css" />
    <link rel="stylesheet" href="/css/about.css" />
    <link rel="stylesheet" href="/css/artifacts.css" />
  </head>
  <body>
    <div class="beacon beacon--home reader-beacon">
      <div id="site-nav"></div>
      <div class="artifact-layout">
        <div id="app" class="artifact-reader-content">
          <header class="artifact-detail__header artifact-detail__header--essay">
            <p class="artifact-detail__type">${escapeHtml(typeLabel)}</p>
            <h1 class="about-page__title">${escapeHtml(title)}</h1>
            ${navHtml}
            <p class="artifact-detail__meta">Listed <code>${escapeHtml(listed)}</code></p>
          </header>
          <div class="about-page artifact-essay about-page--prose${quoteClass}">
            <article aria-label="${ariaLabel}">${article}</article>
            ${disclosure}
          </div>
          <p class="artifact-detail__back"><a href="/artifacts/">← Artifacts</a> · <a href="/">Home</a></p>
        </div>
      </div>
      <div id="site-footer"></div>
    </div>
    <script type="module">
      import { mountSiteNav } from "/js/site-nav.js";
      import { mountSiteFooter } from "/js/site-footer.js";

      mountSiteNav(document.getElementById("site-nav"), "artifacts");
      mountSiteFooter(document.getElementById("site-footer"), { minimal: true });
    </script>
  </body>
</html>
`;
}

function main() {
  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf-8"));
  const sorted = sortArtifacts(registry.artifacts || []);
  let count = 0;

  for (const artifact of registry.artifacts || []) {
    if ((artifact.type !== "essay" && artifact.type !== "quote") || !artifact.id) continue;
    if (!artifact.body_path) continue;
    const bodyText = readBody(artifact.body_path);
    const outDir = path.join(ROOT, "artifacts", artifact.id);
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, "index.html");
    fs.writeFileSync(outPath, essayPageHtml(artifact, bodyText, sorted));
    console.log(`artifacts/${artifact.id}/index.html (static ${artifact.type})`);
    count += 1;
  }

  if (!count) console.log("No essay artifacts to build.");
}

main();
