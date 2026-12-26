/** Shared essay prose HTML (build + optional tests). */

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function applyMarkdownLinks(escapedText) {
  let out = escapedText.replace(
    /\[([^\]]+)\]\[(\d+)\]/g,
  (_, label, n) =>
    `<a href="#ref-${n}" class="about-ref">${label}<sup class="about-ref__mark" aria-hidden="true">${n}</sup></a>`,
  );
  out = out.replace(/\(\[(\d+)\]\)/g, '(<a href="#ref-$1" class="about-ref about-ref--cite"><sup class="about-ref__mark">$1</sup></a>)');
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const href = String(url).trim();
    if (!/^https?:\/\//i.test(href)) return `[${label}](${url})`;
    return `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${label}</a>`;
  });
  return out;
}

function inlineProseHtml(raw) {
  const parts = String(raw).split(/\*\*(.+?)\*\*/g);
  let out = "";
  for (let i = 0; i < parts.length; i++) {
    const chunk = escapeHtml(parts[i]);
    if (i % 2 === 1) out += `<strong>${chunk}</strong>`;
    else out += applyMarkdownLinks(chunk);
  }
  return out;
}

function isAttributionLine(text) {
  return /^[—–-]\s/.test(String(text || "").trim());
}

function blockquoteHtmlFromBlock(trimmed) {
  const lines = trimmed.split("\n");
  if (!lines.every((line) => line.trim() === "" || line.startsWith(">"))) {
    return null;
  }
  const inner = lines
    .map((line) => line.replace(/^>\s?/, "").trim())
    .filter((line) => line && !isAttributionLine(line))
    .join(" ");
  if (!inner) return null;
  return `<blockquote class="about-page__pullquote"><p>${inlineProseHtml(inner)}</p></blockquote>`;
}

function attributionHtmlFromBlock(trimmed) {
  const para = trimmed.replace(/\n+/g, " ").trim();
  if (!isAttributionLine(para)) return null;
  return `<p class="about-page__attribution">${inlineProseHtml(para)}</p>`;
}

function verseHtmlFromBlock(trimmed) {
  const lines = trimmed.split("\n");
  if (!lines.every((line) => line.trim() === "" || line.startsWith("|"))) {
    return null;
  }
  const inner = lines
    .map((line) => line.replace(/^\|\s?/, "").trim())
    .filter(Boolean)
    .map((line) => inlineProseHtml(line))
    .join("<br />");
  if (!inner) return null;
  return `<blockquote class="about-page__verse"><p>${inner}</p></blockquote>`;
}

function unorderedListHtml(trimmed) {
  const lines = trimmed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length || !lines.every((line) => /^[-*]\s+/.test(line))) return null;
  const items = lines.map((line) => {
    const body = line.replace(/^[-*]\s+/, "");
    return `<li>${inlineProseHtml(body)}</li>`;
  });
  return `<ul class="about-page__list">${items.join("")}</ul>`;
}

function referencesListHtml(trimmed) {
  const lines = trimmed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length || !lines.every((line) => /^\d+\.\s/.test(line))) return null;
  const items = lines.map((line) => {
    const n = line.match(/^(\d+)\./)?.[1] || "";
    const body = line.replace(/^\d+\.\s/, "");
    return `<li id="ref-${escapeHtml(n)}">${inlineProseHtml(body)}</li>`;
  });
  return `<ol class="about-page__references">${items.join("")}</ol>`;
}

export function essayAiDisclosureHtml(disclosure) {
  if (!disclosure) return "";
  if (typeof disclosure === "string") {
    const t = disclosure.trim();
    if (!t) return "";
    return `<section class="about-disclosure" aria-labelledby="artifact-ai-disclosure">
    <h2 id="artifact-ai-disclosure">AI Disclosure</h2>
    <p>${escapeHtml(t)}</p>
  </section>`;
  }
  const parts = [];
  if (disclosure.summary) {
    parts.push(`<p>${inlineProseHtml(disclosure.summary)}</p>`);
  }
  const notes = Array.isArray(disclosure.notes) ? disclosure.notes : [];
  if (notes.length) {
    const items = notes
      .map((n) => {
        const label = n.label ? `<strong>${escapeHtml(n.label)}:</strong> ` : "";
        return `<li>${label}${inlineProseHtml(n.text || "")}</li>`;
      })
      .join("");
    parts.push(`<ul class="about-colophon">${items}</ul>`);
  }
  if (!parts.length) return "";
  const heading = disclosure.heading || "AI Disclosure";
  const headingId = `artifact-${heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "notes"}`;
  return `<section class="about-disclosure" aria-labelledby="${escapeHtml(headingId)}">
    <h2 id="${escapeHtml(headingId)}">${escapeHtml(heading)}</h2>
    ${parts.join("\n    ")}
  </section>`;
}

export function proseHtmlFromText(raw, aboutStyle = false) {
  const blocks = String(raw || "")
    .trim()
    .split(/\n\n+/);
  let firstPara = true;
  return blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";
      if (trimmed.startsWith("## ")) {
        const title = trimmed.slice(3).trim();
        const id =
          title.toLowerCase() === "references" ? ' id="references"' : "";
        return `<h2${id}>${escapeHtml(title)}</h2>`;
      }
      const verse = verseHtmlFromBlock(trimmed);
      if (verse) return verse;
      const quote = blockquoteHtmlFromBlock(trimmed);
      if (quote) return quote;
      const ulist = unorderedListHtml(trimmed);
      if (ulist) return ulist;
      const refs = referencesListHtml(trimmed);
      if (refs) return refs;
      const attribution = attributionHtmlFromBlock(trimmed);
      if (attribution) return attribution;
      const para = trimmed.replace(/\n+/g, " ");
      if (aboutStyle) {
        const lead = firstPara ? ` class="about-page__lead"` : "";
        firstPara = false;
        return `<p${lead}>${inlineProseHtml(para)}</p>`;
      }
      return `<p>${inlineProseHtml(para)}</p>`;
    })
    .filter(Boolean)
    .join("\n");
}

export function formatArtifactDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(0, 10);
}
