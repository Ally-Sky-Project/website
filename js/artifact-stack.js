import {
  artifactTypeLabel,
  coverUrlForArtifact,
  expandArtifactListing,
  formatArtifactDate,
  hrefForArtifact,
  hrefForArtifactVariant,
  publishedAtForListing,
} from "./artifacts.js";

const REGISTRY_URL = "/artifacts/registry.json";

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function stackItemHtml(a, variant, i) {
  const pageHref = variant ? hrefForArtifactVariant(a, variant) : hrefForArtifact(a);
  const href = escapeHtml(pageHref);
  const title = escapeHtml(a.title || "Untitled");
  const type = escapeHtml(artifactTypeLabel(a));
  const date = escapeHtml(formatArtifactDate(publishedAtForListing(a, variant)));
  const latest = i === 0 ? " artifact-stack__item--latest" : "";
  const versionsSummary =
    !variant?.label && Array.isArray(a.versions) && a.versions.length > 1
      ? a.versions.map((v) => v.short_label || v.label || v.id).join(" · ")
      : "";
  const sub = variant?.label
    ? `<span class="artifact-stack__variant">${escapeHtml(variant.label)}</span>`
    : versionsSummary
      ? `<span class="artifact-stack__variant">${escapeHtml(versionsSummary)}</span>`
      : "";
  const cover = coverUrlForArtifact(a, variant || undefined);
  const thumb = cover
    ? `<span class="artifact-stack__frame"><img class="artifact-stack__cover" src="${escapeHtml(cover)}" alt="" width="9" height="16" loading="lazy" decoding="async" /></span>`
    : `<span class="artifact-stack__frame artifact-stack__frame--empty" aria-hidden="true"></span>`;

  return `<li class="artifact-stack__item${latest}">
    <a class="artifact-stack__link" href="${href}">
      ${thumb}
      <span class="artifact-stack__text">
        <span class="artifact-stack__type">${type}</span>
        <span class="artifact-stack__title">${title}</span>
        ${sub}
        <span class="artifact-stack__date">${date}</span>
      </span>
    </a>
  </li>`;
}

/**
 * @param {HTMLElement} root
 * @param {{ limit?: number }} [opts]
 */
export async function mountArtifactStack(root, opts = {}) {
  const limit = opts.limit ?? 20;
  if (!root) return;

  let registry;
  try {
    const res = await fetch(REGISTRY_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`Registry HTTP ${res.status}`);
    registry = await res.json();
  } catch {
    root.hidden = true;
    return;
  }

  const rows = expandArtifactListing(registry.artifacts || []).slice(0, limit);
  if (!rows.length) {
    root.hidden = true;
    return;
  }

  const items = rows.map(({ artifact, variant }, i) => stackItemHtml(artifact, variant, i)).join("");

  root.innerHTML = `
    <header class="artifact-stack__header">
      <h2 class="artifact-stack__label"><span class="stack-pane__tag">[01]</span> ./artifacts</h2>
      <p class="artifact-stack__footer">
        <a class="artifact-stack__registry" href="/artifacts/">[registry →]</a>
      </p>
    </header>
    <div class="artifact-stack__scroller">
      <button type="button" class="artifact-stack__scroll artifact-stack__scroll--prev" aria-label="Scroll artifacts left" hidden>&lt;</button>
      <ol class="artifact-stack__list">${items}</ol>
      <button type="button" class="artifact-stack__scroll artifact-stack__scroll--next" aria-label="Scroll artifacts right" hidden>&gt;</button>
    </div>`;
  root.hidden = false;
  initArtifactScroller(root);
}

/**
 * @param {HTMLElement} root
 */
function initArtifactScroller(root) {
  const list = root.querySelector(".artifact-stack__list");
  const btnPrev = root.querySelector(".artifact-stack__scroll--prev");
  const btnNext = root.querySelector(".artifact-stack__scroll--next");
  if (!list || !btnPrev || !btnNext) return;

  function scrollStep(dir) {
    const item = list.querySelector(".artifact-stack__item");
    const gap = parseFloat(getComputedStyle(list).columnGap || getComputedStyle(list).gap) || 12;
    const step = (item?.getBoundingClientRect().width || 240) + gap;
    list.scrollBy({ left: dir * step, behavior: "smooth" });
  }

  function updateButtons() {
    const maxScroll = list.scrollWidth - list.clientWidth;
    const show = maxScroll > 4;
    btnPrev.hidden = !show;
    btnNext.hidden = !show;
    if (!show) return;
    btnPrev.disabled = list.scrollLeft <= 2;
    btnNext.disabled = list.scrollLeft >= maxScroll - 2;
  }

  btnPrev.addEventListener("click", () => scrollStep(-1));
  btnNext.addEventListener("click", () => scrollStep(1));
  list.addEventListener("scroll", updateButtons, { passive: true });
  window.addEventListener("resize", updateButtons);
  updateButtons();
}
