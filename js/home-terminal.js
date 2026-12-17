const STATIC_ROUTES = {
  "~": "/",
  "/": "/",
  home: "/",
  transmissions: "/artifacts/transmissions/",
  tx: "/artifacts/transmissions/",
  "artifacts/transmissions": "/artifacts/transmissions/",
  artifacts: "/artifacts/",
  about: "/about/",
  readme: "/about/",
  "readme.md": "/about/",
  privacy: "/legal/privacy.html",
  "feed.xml": "/feed.xml",
  rss: "/feed.xml",
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function fetchRegistries() {
  const [txRes, artRes] = await Promise.all([
    fetch("/comic/registry.json").catch(() => null),
    fetch("/artifacts/registry.json").catch(() => null),
  ]);
  const txJson = txRes && txRes.ok ? await txRes.json().catch(() => null) : null;
  const artJson = artRes && artRes.ok ? await artRes.json().catch(() => null) : null;
  return {
    releases: (txJson?.releases || []).filter((r) => r.slot > 0).sort((a, b) => b.slot - a.slot),
    artifacts: artJson?.artifacts || [],
  };
}

/**
 * @param {HTMLElement | null} root
 */
export function mountHomeTerminal(root) {
  if (!root) return;

  const form = root.querySelector("#home-terminal-form");
  const input = root.querySelector("#home-terminal-input");
  const log = root.querySelector("#home-terminal-log");
  if (!form || !input || !log) return;

  /** @type {string[]} */
  const history = [];
  let historyIdx = -1;
  /** @type {{ releases: any[], artifacts: any[] } | null} */
  let cachedRegistries = null;

  async function ensureRegistries() {
    if (!cachedRegistries) {
      cachedRegistries = await fetchRegistries();
    }
    return cachedRegistries;
  }

  function appendLog(cmd, outHtml, isErr = false) {
    const item = document.createElement("div");
    item.className = "home-terminal__log-item";
    item.innerHTML = `<div class="home-terminal__log-cmd"><span class="home-terminal__prompt-user">ally@sky-beacon</span>:<span class="home-terminal__prompt-dir">~</span>$ ${escapeHtml(cmd)}</div><pre class="home-terminal__log-out${isErr ? " home-terminal__log-err" : ""}">${outHtml}</pre>`;
    log.appendChild(item);
  }

  async function resolveTarget(rawTarget) {
    const clean = String(rawTarget || "")
      .trim()
      .replace(/^\.\//, "")
      .replace(/^\/+|\/+$/g, "")
      .toLowerCase();
    if (!clean) return null;
    if (STATIC_ROUTES[clean]) return STATIC_ROUTES[clean];

    const slotMatch = clean.match(/^(?:(?:artifacts\/)?transmissions\/)?(\d+)$/);
    if (slotMatch) return `/${slotMatch[1]}/`;

    const { releases, artifacts } = await ensureRegistries();
    const txHit = releases.find(
      (r) => String(r.id).toLowerCase() === clean || String(r.slot) === clean,
    );
    if (txHit) return `/${txHit.slot}/`;

    const artClean = clean.replace(/^artifacts\//, "");
    const artHit = artifacts.find((a) => String(a.id).toLowerCase() === artClean);
    if (artHit) return artHit.page_href || `/artifacts/${artHit.id}/`;

    return null;
  }

  async function runCommand(raw) {
    const line = raw.trim();
    if (!line) return;

    history.unshift(line);
    historyIdx = -1;

    const parts = line.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(" ");

    if (cmd === "clear" || cmd === "cls") {
      log.innerHTML = "";
      return;
    }

    if (cmd === "help" || cmd === "?") {
      appendLog(
        line,
        [
          "available commands:",
          "  ls [dir]         list routes, transmissions, and artifacts",
          "  cd &lt;target&gt;      navigate to route, slot (/1../5), or artifact slug",
          "  open &lt;target&gt;    alias for cd",
          "  cat &lt;file&gt;       read motd | about | status",
          "  pwd | whoami     session info",
          "  clear            clear command output",
        ].join("\n"),
      );
      return;
    }

    if (cmd === "pwd") {
      appendLog(line, "/home/ally");
      return;
    }

    if (cmd === "whoami") {
      appendLog(line, "ally (tty0)");
      return;
    }

    if (cmd === "uname") {
      appendLog(line, "AllySkyOS 2026.12 sky-beacon x86_64/silicon");
      return;
    }

    if (cmd === "date") {
      appendLog(line, new Date().toISOString());
      return;
    }

    if (cmd === "ls" || cmd === "ll" || cmd === "dir") {
      const target = arg.replace(/^\.\//, "").replace(/^\/+|\/+$/g, "").toLowerCase();
      const { releases, artifacts } = await ensureRegistries();

      if (target === "transmissions" || target === "tx" || target === "artifacts/transmissions") {
        const lines = releases.map(
          (r) => `<a href="/${r.slot}/">/${r.slot}/</a>  ${escapeHtml(r.title || r.id)}`,
        );
        appendLog(line, lines.join("\n") || "no transmissions indexed");
        return;
      }

      if (target === "artifacts") {
        const lines = [
          `<a href="/artifacts/transmissions/">transmissions/</a>  [DIR]     (${releases.length} slots)`,
          ...artifacts.map((a) => {
            const href = a.page_href || `/artifacts/${a.id}/`;
            const tag = `[${String(a.type || "artifact").toUpperCase()}]`;
            return `<a href="${escapeHtml(href)}">${escapeHtml(a.id)}</a>  ${escapeHtml(tag)}  ${escapeHtml(a.title || a.id)}`;
          }),
        ];
        appendLog(line, lines.join("\n") || "no artifacts indexed");
        return;
      }

      const lines = [
        `<a href="/artifacts/">artifacts/</a>      essays, tracks, lenses &amp; transmissions/ (${artifacts.length} items + ${releases.length} slots)`,
        `<a href="/about/">README</a>          about this project`,
        `<a href="/feed.xml">feed.xml</a>        atom syndication`,
      ];
      appendLog(line, lines.join("\n"));
      return;
    }

    if (cmd === "cat") {
      const f = arg.replace(/^\/?(etc\/)?/, "").toLowerCase();
      if (!f || f === "motd") {
        appendLog(
          line,
          "The Ally Sky Project — science fiction across narrative, music, visual art, and interactive design.",
        );
        return;
      }
      if (f === "about" || f === "readme" || f === "readme.md") {
        appendLog(
          line,
          'Read README at <a href="/about/">/about/</a> — "Is Art the Solution to Existential AI Dread?"',
        );
        return;
      }
      if (f === "status") {
        const { releases, artifacts } = await ensureRegistries();
        appendLog(
          line,
          `beacon: online | transmissions: ${releases.length} | artifacts: ${artifacts.length} | rss: /feed.xml`,
        );
        return;
      }
      appendLog(line, `cat: ${escapeHtml(arg)}: No such file`, true);
      return;
    }

    if (cmd === "cd" || cmd === "open") {
      if (!arg) {
        appendLog(line, "usage: cd &lt;transmissions|artifacts|about|1..5|slug&gt;");
        return;
      }
      const dest = await resolveTarget(arg);
      if (dest) {
        appendLog(line, `-> ${escapeHtml(dest)}`);
        window.location.href = dest;
        return;
      }
      appendLog(line, `${escapeHtml(cmd)}: ${escapeHtml(arg)}: No such route or slug`, true);
      return;
    }

    const directRoute = await resolveTarget(line);
    if (directRoute) {
      appendLog(line, `-> ${escapeHtml(directRoute)}`);
      window.location.href = directRoute;
      return;
    }

    appendLog(line, `zsh: command not found: ${escapeHtml(cmd)} (try 'help')`, true);
  }

  form.addEventListener("click", () => {
    input.focus();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = input.value;
    input.value = "";
    await runCommand(val);
  });

  input.addEventListener("keydown", async (e) => {
    if (e.key === "ArrowUp") {
      if (!history.length) return;
      e.preventDefault();
      historyIdx = Math.min(historyIdx + 1, history.length - 1);
      input.value = history[historyIdx];
    } else if (e.key === "ArrowDown") {
      if (!history.length) return;
      e.preventDefault();
      historyIdx = Math.max(historyIdx - 1, -1);
      input.value = historyIdx === -1 ? "" : history[historyIdx];
    } else if (e.key === "Tab") {
      const val = input.value;
      const m = val.match(/^(cd|open|ls)\s+(\S*)$/i);
      if (!m) return;
      e.preventDefault();
      const prefix = m[2].toLowerCase();
      const { releases, artifacts } = await ensureRegistries();
      const candidates = [
        "artifacts",
        "artifacts/transmissions",
        "transmissions",
        "README",
        "about",
        "feed.xml",
        ...releases.map((r) => String(r.slot)),
        ...artifacts.map((a) => a.id),
      ];
      const hit = candidates.find((c) => c.toLowerCase().startsWith(prefix));
      if (hit) input.value = `${m[1]} ${hit}`;
    }
  });
}
