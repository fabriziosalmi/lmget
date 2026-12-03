// lmget.org: theme toggle, auto-detected language + footer switch, command
// builder, OS install tabs, copy buttons, interactive run hashes, and
// filterable nicknames / mirrored models panels.

// --- automatic language (browser/OS locale, with small footer override) --

const IT = {
  "nav.use": "Uso",
  "nav.apps": "App",
  "nav.nicknames": "Nickname",
  "nav.mirrors": "Mirror",
  "nav.ask": "Chiedi",
  "nav.index": "Indice",
  "hero.h1a": "Scarica",
  "hero.word": "modelli",
  "hero.h1b": "open dalle fonti, verificati.",
  "hero.sub": "Un tool da riga di comando che scarica pesi di modelli open e verifica ogni file con l'hash pubblicato dalla fonte, o quello che fissi tu.",
  "hero.askLink": "Fai una domanda su lmget ↓",
  "hero.docsLink": "Leggi la documentazione",
  "btn.copy": "Copia",
  "builder.title": "Costruisci un comando",
  "builder.badge": "alias firmati",
  "builder.model": "1. Nickname modello",
  "builder.target": "2. Dove cercano i tuoi tool",
  "builder.dir": "Cartella",
  "builder.meta": "Legge memoria della macchina e app installate, propone la variante adatta e chiede conferma prima di scaricare.",
  "sec.use": "Uso",
  "sec.useSub": "Un nome in ingresso, un modello verificato dove lo cercano i tuoi tool.",
  "use.1": "Un nickname: lmget legge memoria e app installate su questa macchina, propone la variante Qwen3.5 adatta e chiede prima di scaricare.",
  "use.2": "Scarica, verifica e collega nella cache di Hugging Face.",
  "use.3": "Mostra il piano senza scaricare alcun peso.",
  "use.4a": "Collega in oMLX.",
  "use.4b": "e",
  "use.4c": "collegano in quelle app.",
  "use.5": "Finisce in Ollama, pronto per",
  "sec.run": "Un'esecuzione reale",
  "sec.runSub": "Ogni file verificato con l'hash pubblicato dalla sua fonte.",
  "run.note": "Output di --plain, in colonne, con ogni sha256 abbreviato (clicca o tocca un digest per espanderlo; su schermi stretti viene omesso). Ognuno è quello pubblicato da Hugging Face per quel file a quel commit.",
  "sec.what": "Cosa fa",
  "sec.whatSub": "Da Hugging Face (ModelScope come seconda origine), registro Ollama, registri OCI e URL https.",
  "feat.1t": "Ogni file verificato",
  "feat.1p": "Controllato contro l'hash pubblicato dalla fonte o quello fissato da te.",
  "feat.2t": "Niente pickle nascosti",
  "feat.2p": "Contenuti pickle sotto altro nome vengono rifiutati; i pesi pickle vengono saltati se esistono safetensors.",
  "feat.3t": "Salvato una sola volta",
  "feat.3p": "Download paralleli e riprendibili, ogni file salvato una volta per sha256.",
  "feat.4t": "Dove cercano i tuoi tool",
  "feat.4p": "Collegato in Hugging Face cache, Ollama, oMLX, LM Studio, Jan, LocalAI, exo, colibri, ComfyUI o una cartella.",
  "feat.5t": "Nickname",
  "feat.5p": "qwen, whisper o embed scelgono la variante adatta alla macchina; la lista è firmata come l'indice.",
  "feat.6t": "Quando la fonte fallisce",
  "feat.6p": "Indice firmato e nodi mirror tengono disponibili i modelli elencati, anche al primo avvio.",
  "sec.works": "Compatibile con",
  "sec.worksSubA": "Verificato dal codice o dalla documentazione di ogni progetto il",
  "sec.worksSubB": "Cartelle e layout sono nel",
  "works.1": "Cache di Hugging Face",
  "works.3": "Cartelle dedicate",
  "works.4": "Una cartella semplice",
  "works.5": "Tramite un server locale",
  "sec.nick": "Nickname",
  "sec.nickSub": "Un solo nome, la variante che entra: lmget la sceglie e chiede prima di scaricare.",
  "sec.mirror": "Modelli in mirror",
  "sec.mirrorSub": "Serviti dai nodi del progetto quando la fonte fallisce, ogni file elencato con il suo sha256.",
  "sec.ask": "Chiedi di lmget",
  "sec.askSub": "Nessun LLM dietro questa chat: ogni risposta è scritta a mano e verificata sul codice di lmget.",
  "ask.head": "Risposte verificate",
  "ask.clear": "Pulisci",
  "ask.btn": "Chiedi",
  "sec.install": "Installa",
  "sec.installSub": "macOS, Linux e Windows, amd64 e arm64.",
  "install.noteA": "Lo",
  "install.script": "script",
  "install.noteB": "verifica l'archivio contro i checksum della release e, se",
  "install.noteC": "è installato e autenticato, la sua build provenance, poi installa in",
  "install.noteD": "Oppure scarica un archivio dalla",
  "install.latest": "ultima release",
  "foot.source": "Sorgente",
  "foot.index": "Indice firmato",
  "foot.security": "Sicurezza",
};

const STARTERS_EN = [
  "Why not just use huggingface-cli?",
  "Why not just use ollama pull?",
  "Is lmget safe?",
  "Does lmget work offline?",
];
const STARTERS_IT = [
  "Perché non usare semplicemente huggingface-cli?",
  "Perché non usare semplicemente ollama pull?",
  "lmget è sicuro?",
  "lmget funziona offline?",
];

const origEn = new Map();
for (const node of document.querySelectorAll("[data-i18n]")) {
  origEn.set(node, node.textContent);
}

let activeLang = document.documentElement.lang === "it" ? "it" : "en";
const langBtn = document.getElementById("lang-toggle");

function applyLang(lang, persist = false) {
  activeLang = lang === "it" ? "it" : "en";
  document.documentElement.lang = activeLang;
  if (persist) {
    try { localStorage.setItem("lmget-lang", activeLang); } catch { /* ignore */ }
  }
  for (const [node, enText] of origEn) {
    const key = node.dataset.i18n;
    node.textContent = activeLang === "it" && IT[key] ? IT[key] : enText;
  }
  for (const btn of document.querySelectorAll(".copy-button")) {
    const base = activeLang === "it" ? "Copia" : "Copy";
    btn.dataset.label = base;
    if (!btn.hasAttribute("data-copied") && !btn.hasAttribute("data-failed")) {
      const lbl = btn.querySelector(".copy-label");
      if (lbl) lbl.textContent = base;
    }
  }
  const askInput = document.getElementById("ask-q");
  if (askInput) {
    askInput.placeholder = activeLang === "it" ? "Fai una domanda su lmget" : "Ask a question about lmget";
  }
  const starterBtns = document.querySelectorAll(".ask-starters button[data-starter]");
  const starterList = activeLang === "it" ? STARTERS_IT : STARTERS_EN;
  starterBtns.forEach((b, i) => {
    if (starterList[i]) b.textContent = starterList[i];
  });
  if (langBtn) {
    langBtn.textContent = activeLang === "it" ? "English" : "Italiano";
    langBtn.setAttribute("aria-label", activeLang === "it" ? "Switch site language to English" : "Cambia lingua del sito in italiano");
    langBtn.hidden = false;
  }
  window.dispatchEvent(new CustomEvent("lmget:lang", { detail: activeLang }));
}

if (langBtn) {
  langBtn.addEventListener("click", () => applyLang(activeLang === "it" ? "en" : "it", true));
}
applyLang(activeLang, false);

// --- light / dark theme toggle (footer, matches OS by default) -----------

const themeBtn = document.getElementById("theme-toggle");
if (themeBtn) {
  const root = document.documentElement;
  const currentTheme = () => {
    const saved = root.dataset.theme;
    if (saved === "light" || saved === "dark") return saved;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  };
  const syncThemeBtn = () => {
    const dark = currentTheme() === "dark";
    themeBtn.textContent = dark
      ? (activeLang === "it" ? "Chiaro" : "Light")
      : (activeLang === "it" ? "Scuro" : "Dark");
    themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
    themeBtn.setAttribute("aria-label", dark
      ? (activeLang === "it" ? "Passa al tema chiaro" : "Switch to light theme")
      : (activeLang === "it" ? "Passa al tema scuro" : "Switch to dark theme"));
  };
  syncThemeBtn();
  themeBtn.hidden = false;
  themeBtn.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("lmget-theme", next); } catch { /* ignore */ }
    syncThemeBtn();
  });
  window.addEventListener("lmget:lang", syncThemeBtn);
}

// --- copy buttons --------------------------------------------------------

const timers = new WeakMap();

function report(button, ok) {
  const label = button.querySelector(".copy-label");
  const status = button.nextElementSibling; // the role="status" sr-only node
  const base = button.dataset.label || (activeLang === "it" ? "Copia" : "Copy");
  clearTimeout(timers.get(button));
  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");
  if (status) status.textContent = "";
  requestAnimationFrame(() => {
    button.setAttribute(ok ? "data-copied" : "data-failed", "");
    if (label) label.textContent = ok ? (activeLang === "it" ? "Copiato" : "Copied") : (activeLang === "it" ? "Errore" : "Failed");
    if (status) status.textContent = ok ? (activeLang === "it" ? "Copiato negli appunti" : "Copied to clipboard") : (activeLang === "it" ? "Copia non riuscita" : "Copy failed");
  });
  timers.set(button, setTimeout(() => {
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    if (label) label.textContent = base;
    if (status) status.textContent = "";
  }, 1800));
}

async function copyText(button, text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return;
  try {
    await navigator.clipboard.writeText(trimmed);
    report(button, true);
  } catch {
    report(button, false);
  }
}

function copy(button, target) {
  return copyText(button, target.innerText);
}

if ("CommandEvent" in window) {
  document.addEventListener("command", (event) => {
    if (event.command === "--copy") copy(event.source, event.target);
  }, true);
} else {
  document.addEventListener("click", (event) => {
    const button = event.target.closest('button[command="--copy"]');
    if (!button) return;
    const target = document.getElementById(button.getAttribute("commandfor"));
    if (target) copy(button, target);
  });
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-copy]");
  if (!button) return;
  copyText(button, button.dataset.copy);
});

for (const wrap of document.querySelectorAll(".copy[hidden], .copy-inline[hidden]")) {
  wrap.hidden = false;
}

// --- OS install tabs (synchronized between hero and footer Install) ------

const osBoxes = [...document.querySelectorAll("[data-os-tabs]")];

function selectOS(os, focusBox) {
  for (const box of osBoxes) {
    const tabs = [...box.querySelectorAll('[role="tab"]')];
    const panels = [...box.querySelectorAll('[role="tabpanel"]')];
    for (const tab of tabs) {
      const active = tab.dataset.os === os;
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
      if (active && focusBox === box) tab.focus();
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.osPanel !== os;
    }
  }
}

for (const box of osBoxes) {
  const tablist = box.querySelector('[role="tablist"]');
  if (!tablist) continue;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  tablist.addEventListener("click", (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    selectOS(tab.dataset.os);
  });
  tablist.addEventListener("keydown", (event) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let next = -1;
    if (event.key === "ArrowRight") next = (i + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    event.preventDefault();
    selectOS(tabs[next].dataset.os, box);
  });
}

const isWindows = navigator.userAgentData?.platform === "Windows" || /Windows/i.test(navigator.userAgent);
if (isWindows && osBoxes.length) selectOS("win");

// --- interactive command builder (hero right column) ---------------------

const builderState = { model: "qwen", target: "", aliases: null };
const builderModels = document.getElementById("builder-models");
const builderTargets = document.getElementById("builder-targets");
const builderCode = document.getElementById("builder-code");
const builderMeta = document.getElementById("builder-meta");
const builderBadge = document.getElementById("builder-badge");

function renderBuilder() {
  if (!builderCode) return;
  const cmd = builderState.target
    ? `lmget ${builderState.model} --to ${builderState.target}`
    : `lmget ${builderState.model}`;
  builderCode.textContent = cmd;

  if (builderModels) {
    for (const b of builderModels.querySelectorAll("button[data-model]")) {
      b.setAttribute("aria-pressed", b.dataset.model === builderState.model ? "true" : "false");
    }
  }
  if (builderTargets) {
    for (const b of builderTargets.querySelectorAll("button[data-target]")) {
      b.setAttribute("aria-pressed", b.dataset.target === builderState.target ? "true" : "false");
    }
  }
  if (builderMeta && builderState.aliases) {
    const a = builderState.aliases[builderState.model];
    if (a) {
      const vs = Array.isArray(a.variants) ? a.variants : [];
      const sizes = vs.map((v) => v.bytes || 0).filter((n) => n > 0);
      const fmts = [...new Set(vs.map((v) => String(v.format || "")).filter(Boolean))].join(", ");
      const range = !sizes.length ? "" : (bytes(Math.min(...sizes)) === bytes(Math.max(...sizes))
        ? bytes(Math.max(...sizes))
        : `${bytes(Math.min(...sizes))} to ${bytes(Math.max(...sizes))}`);
      const parts = [String(a.family || builderState.model), `${vs.length} ${vs.length === 1 ? "variant" : "variants"}`];
      if (range) parts.push(range);
      if (fmts) parts.push(fmts);
      builderMeta.textContent = parts.join(" · ");
    }
  }
}

if (builderModels) {
  builderModels.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-model]");
    if (!btn) return;
    builderState.model = btn.dataset.model;
    renderBuilder();
  });
}

if (builderTargets) {
  builderTargets.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-target]");
    if (!btn) return;
    builderState.target = btn.dataset.target;
    renderBuilder();
  });
}

function hydrateBuilder(al) {
  if (!al || !builderModels) return;
  builderState.aliases = al.aliases;
  const names = Object.keys(al.aliases).sort((a, b) => (a === "qwen" ? -1 : b === "qwen" ? 1 : a.localeCompare(b)));
  const pills = names.map((name) => {
    const btn = el("button", name, "pill");
    btn.type = "button";
    btn.dataset.model = name;
    btn.setAttribute("aria-pressed", name === builderState.model ? "true" : "false");
    return btn;
  });
  builderModels.replaceChildren(...pills);
  if (builderBadge) {
    builderBadge.dataset.count = String(names.length);
    builderBadge.textContent = `${names.length} ${activeLang === "it" ? "alias firmati" : "signed aliases"}`;
  }
  renderBuilder();
}

// --- jump to Ask input ---------------------------------------------------

const jumpAsk = document.getElementById("jump-ask");
if (jumpAsk) {
  jumpAsk.addEventListener("click", () => {
    setTimeout(() => document.getElementById("ask-q")?.focus({ preventScroll: true }), 250);
  });
}

// --- interactive sha256 digests in "A real run" --------------------------

for (const btn of document.querySelectorAll(".term button.h[data-full]")) {
  btn.addEventListener("click", () => {
    const open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", open ? "false" : "true");
    btn.textContent = open ? btn.dataset.short : btn.dataset.full;
  });
}

// --- the chat: site/chat/ui.js, loaded the first time the form is touched;
// with a deploy's version (data-chat-v, written by scripts/site-stamp.py) on
// every file it loads ---

const ask = document.getElementById("ask");
if (ask) {
  const v = ask.dataset.chatV ? `?v=${ask.dataset.chatV}` : "";
  let chat = null;
  const load = () => (chat ??= import(`/chat/ui.js${v}`).then((m) => m.start(ask, v)));
  ask.addEventListener("focusin", load, { once: true });
  ask.addEventListener("pointerenter", load, { once: true });
  const showError = () => {
    chat = null;
    const log = ask.querySelector(".ask-log");
    log.replaceChildren(el("p", "The answers could not be loaded. The docs: github.com/fabriziosalmi/lmget", "ask-q"));
    log.hidden = false;
  };
  ask.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      (await load()).submit();
    } catch {
      showError();
    }
  });
  const starters = ask.querySelector(".ask-starters");
  if (starters) {
    starters.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-starter]");
      if (!btn) return;
      try {
        await (await load()).ask(btn.textContent);
      } catch {
        showError();
      }
    });
  }
}

// --- helpers -------------------------------------------------------------

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text; // never innerHTML: the index is data
  if (cls) e.className = cls;
  return e;
}

function makeCopyCell(cmd) {
  const td = el("td", undefined, "act");
  const btn = el("button", undefined, "copy-button copy-mini");
  const base = activeLang === "it" ? "Copia" : "Copy";
  btn.type = "button";
  btn.dataset.copy = cmd;
  btn.dataset.label = base;
  btn.append(el("span", base, "copy-label"), el("span", ` ${cmd}`, "sr"));
  const status = el("span", "", "sr");
  status.setAttribute("role", "status");
  td.append(btn, status);
  return td;
}

function bytes(n) {
  const units = ["B", "kB", "MB", "GB", "TB"];
  let i = 0;
  while ((n >= 1000 || (i > 0 && n.toFixed(n >= 100 ? 0 : 1) === "1000")) && i < units.length - 1) {
    n /= 1000;
    i++;
  }
  return `${n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)} ${units[i]}`;
}

function date(s) {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

async function getJSON(path) {
  try {
    const resp = await fetch(path, { cache: "no-cache" });
    return resp.ok ? await resp.json() : null;
  } catch {
    return null;
  }
}

const DAY = 86400000;

function stat(value, label, cls) {
  const d = el("div", undefined, "stat" + (cls ? " " + cls : ""));
  d.append(el("span", value, "stat-value"), el("span", label, "stat-label"));
  return d;
}

function validIndex(ix) {
  return ix && Array.isArray(ix.models) ? ix : null;
}

function validAliases(al) {
  return al && typeof al.aliases === "object" && al.aliases !== null ? al : null;
}

// --- mirrored models (interactive strip + search filter) -----------------

function showIndex(ix) {
  const panel = document.getElementById("index-panel");
  if (!panel || !ix) return;

  const models = ix.models.map((m) => ({
    name: String(m.ref || "").replace(/^hf:/, ""),
    license: String(m.license || ""),
    files: (m.files || []).length,
    bytes: (m.files || []).reduce((s, f) => s + (f.size || 0), 0),
  })).sort((a, b) => b.bytes - a.bytes);
  const totalBytes = models.reduce((s, m) => s + m.bytes, 0) || 1;

  const controls = el("div", undefined, "filter-bar");
  const search = el("input", undefined, "filter-input");
  search.type = "search";
  search.placeholder = "Filter mirrored models or license...";
  search.setAttribute("aria-label", "Filter mirrored models");
  const count = el("span", `${models.length} of ${models.length}`, "filter-count");
  count.setAttribute("aria-live", "polite");
  controls.append(search, count);

  const strip = el("div", undefined, "strip");
  strip.setAttribute("role", "group");
  strip.setAttribute("aria-label", "Mirrored models by size");
  const defaultCap = `${models.length} models · ${bytes(totalBytes)} total`;
  const caption = el("p", defaultCap, "strip-caption");
  caption.setAttribute("aria-live", "polite");

  const table = el("table");
  const head = el("tr");
  for (const [h, c] of [["Model", ""], ["License", ""], ["Files", "num"], ["Size", "num"], ["Command", "num act-h"]]) head.append(el("th", h, c));
  table.append(el("thead"), el("tbody"));
  table.tHead.append(head);

  let pinned = -1;
  const pairs = [];
  const paint = (activeIdx) => {
    pairs.forEach(({ seg, row }, idx) => {
      const on = idx === activeIdx;
      seg.toggleAttribute("data-on", on);
      seg.setAttribute("aria-pressed", idx === pinned ? "true" : "false");
      row.toggleAttribute("data-on", on);
    });
    if (activeIdx >= 0) {
      const { m, pct } = pairs[activeIdx];
      caption.textContent = `${m.name} · ${bytes(m.bytes)} (${pct}%)`;
    } else {
      caption.textContent = defaultCap;
    }
  };

  models.forEach((m, i) => {
    const pct = Math.max(1, Math.round((m.bytes / totalBytes) * 100));
    const seg = el("button", undefined, "strip-seg");
    seg.type = "button";
    seg.style.flexGrow = String(m.bytes);
    seg.title = `${m.name}: ${bytes(m.bytes)} (${pct}%)`;
    seg.setAttribute("aria-label", `${m.name}, ${bytes(m.bytes)} (${pct}%)`);
    seg.setAttribute("aria-pressed", "false");
    strip.append(seg);

    const row = el("tr");
    row.dataset.search = `${m.name} ${m.license}`.toLowerCase();
    const name = el("td", undefined, "model");
    const slash = m.name.indexOf("/");
    if (slash > 0) name.append(el("span", m.name.slice(0, slash + 1), "org"));
    name.append(el("span", m.name.slice(slash + 1), "name"));
    row.append(
      name,
      el("td", m.license, "lic"),
      el("td", m.files === 1 ? "1 file" : m.files + " files", "num files"),
      el("td", bytes(m.bytes), "num size"),
      makeCopyCell(`lmget ${m.name}`),
    );
    pairs.push({ seg, row, m, pct });

    for (const x of [seg, row]) {
      x.addEventListener("pointerenter", () => paint(i));
      x.addEventListener("pointerleave", () => paint(pinned));
    }
    seg.addEventListener("focus", () => paint(i));
    seg.addEventListener("blur", () => paint(pinned));
    seg.addEventListener("click", () => {
      pinned = pinned === i ? -1 : i;
      paint(pinned);
    });
    table.tBodies[0].append(row);
  });

  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const { row } of pairs) {
      const match = !q || row.dataset.search.includes(q);
      row.hidden = !match;
      if (match) shown++;
    }
    count.textContent = `${shown} of ${models.length}`;
  });

  const note = el("p", undefined, "note");
  note.append(
    `Read from the signed index, sequence ${ix.sequence}, valid until `,
    el("span", date(ix.expires), "nowrap"),
    ". lmget verifies its signature before using it; this page only shows it.",
  );
  const scroll = el("div", undefined, "table models");
  scroll.append(table);
  panel.replaceChildren(controls, strip, caption, scroll, note);
}

// --- nicknames (format pills + search filter) ----------------------------

function showAliases(al) {
  const panel = document.getElementById("aliases-panel");
  if (!panel || !al) return;

  const entries = Object.keys(al.aliases).sort().map((name) => {
    const a = al.aliases[name] || {};
    const vs = Array.isArray(a.variants) ? a.variants : [];
    const sizes = vs.map((v) => v.bytes || 0).filter((n) => n > 0);
    const fmtList = [...new Set(vs.map((v) => String(v.format || "")).filter(Boolean))];
    const lo = bytes(Math.min(...sizes)), hi = bytes(Math.max(...sizes));
    const range = !sizes.length ? "" : lo === hi ? hi : `${lo} to ${hi}`;
    return {
      name,
      family: String(a.family || ""),
      kind: a.kind && a.kind !== "chat" ? String(a.kind) : "",
      fmtList,
      formats: fmtList.join(", "),
      range,
    };
  });

  const allFormats = ["all", ...new Set(entries.flatMap((e) => e.fmtList))];
  let activeFmt = "all";

  const controls = el("div", undefined, "filter-bar");
  const pills = el("div", undefined, "filter-pills");
  pills.setAttribute("role", "group");
  pills.setAttribute("aria-label", "Filter nicknames by format");
  for (const fmt of allFormats) {
    const b = el("button", fmt === "all" ? "All" : fmt, "pill");
    b.type = "button";
    b.dataset.fmt = fmt;
    b.setAttribute("aria-pressed", fmt === "all" ? "true" : "false");
    pills.append(b);
  }
  const search = el("input", undefined, "filter-input");
  search.type = "search";
  search.placeholder = "Filter nicknames...";
  search.setAttribute("aria-label", "Filter nicknames");
  const count = el("span", `${entries.length} of ${entries.length}`, "filter-count");
  count.setAttribute("aria-live", "polite");
  controls.append(pills, search, count);

  const table = el("table");
  const head = el("tr");
  for (const [h, c] of [["Nickname", ""], ["Family", ""], ["Formats", ""], ["Sizes", "num"], ["Command", "num act-h"]]) head.append(el("th", h, c));
  table.append(el("thead"), el("tbody"));
  table.tHead.append(head);

  const rows = entries.map((e) => {
    const row = el("tr");
    row.dataset.search = `${e.name} ${e.family} ${e.kind} ${e.formats}`.toLowerCase();
    row.dataset.fmts = e.fmtList.join(" ");
    const family = el("td", undefined, "family");
    family.append(el("span", e.family, "fam"));
    if (e.kind) family.append(" ", el("span", e.kind, "kind"));
    row.append(
      el("td", e.name, "key"),
      family,
      el("td", e.formats, "fmt"),
      el("td", e.range, "num size"),
      makeCopyCell(`lmget ${e.name}`),
    );
    table.tBodies[0].append(row);
    return row;
  });

  const applyFilter = () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const fmtOk = activeFmt === "all" || row.dataset.fmts.split(" ").includes(activeFmt);
      const qOk = !q || row.dataset.search.includes(q);
      const match = fmtOk && qOk;
      row.hidden = !match;
      if (match) shown++;
    }
    count.textContent = `${shown} of ${entries.length}`;
  };

  pills.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-fmt]");
    if (!btn) return;
    activeFmt = btn.dataset.fmt;
    for (const b of pills.querySelectorAll("button[data-fmt]")) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    }
    applyFilter();
  });
  search.addEventListener("input", applyFilter);

  const note = el("p", undefined, "note");
  note.append(
    `${entries.length} nicknames, signed like the index, valid until `,
    el("span", date(al.expires), "nowrap"),
    ".",
  );
  const scroll = el("div", undefined, "table nick");
  scroll.append(table);
  panel.replaceChildren(controls, scroll, note);
}

// --- the hero's word: quiet vertical crossfade ---------------------------

const HOLD = 2400;
const FADE = 180;

function heroCycle() {
  const slot = document.querySelector(".hero .cycle");
  const live = slot?.querySelector(".cycle-live");
  if (!slot || !live) return;
  const wordsFor = (l) => (l === "it" && slot.dataset.wordsIt ? slot.dataset.wordsIt : slot.dataset.words || "").split(" ").filter(Boolean);
  let words = wordsFor(activeLang);
  if (words.length < 2) return;
  let ghosts = [];
  const rebuildGhosts = () => {
    for (const g of ghosts) g.remove();
    ghosts = words.map((w) => slot.appendChild(el("span", w, "cycle-ghost")));
  };
  let current = words[0];
  live.textContent = current;
  rebuildGhosts();
  const fit = (w) => {
    const idx = words.indexOf(w);
    if (idx < 0 || !ghosts[idx]) return;
    const width = ghosts[idx].getBoundingClientRect().width;
    if (width > 0) slot.style.width = `${width}px`;
  };
  fit(current);
  document.fonts?.ready.then(() => fit(current));
  addEventListener("resize", () => fit(current));
  window.addEventListener("lmget:lang", (event) => {
    words = wordsFor(event.detail);
    current = words[0];
    live.textContent = current;
    rebuildGhosts();
    fit(current);
  });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let running = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const swap = async (to) => {
    live.classList.add("cycle-out");
    await wait(FADE);
    current = to;
    live.textContent = to;
    fit(to);
    live.classList.remove("cycle-out");
  };
  const run = async () => {
    if (running || document.hidden) return;
    running = true;
    for (let i = 0; i < words.length; i++) {
      await swap(words[(i + 1) % words.length]);
      if (i < words.length - 1) await wait(HOLD);
    }
    running = false;
  };
  setTimeout(run, 1800);
  slot.parentElement.addEventListener("pointerenter", run);
}

heroCycle();

// --- facts strip ---------------------------------------------------------

function showFacts(ix, al) {
  const box = document.getElementById("facts");
  if (!box) return;
  if (!ix) {
    box.hidden = true;
    return;
  }
  const total = ix.models.reduce((s, m) => s + (m.files || []).reduce((t, f) => t + (f.size || 0), 0), 0);
  const left = Math.floor((new Date(ix.expires) - Date.now()) / DAY);
  const facts = [
    stat(String(ix.models.length), activeLang === "it" ? "modelli in mirror" : "models mirrored"),
    stat(bytes(total), activeLang === "it" ? "verificati con sha256" : "verified by sha256"),
    stat(String((ix.nodes || []).length), activeLang === "it" ? "nodi mirror" : "mirror nodes"),
  ];
  if (al) facts.push(stat(String(Object.keys(al.aliases).length), activeLang === "it" ? "nickname firmati" : "signed nicknames"));
  const dayText = Number.isFinite(left)
    ? (left >= 0
      ? (left === 1 ? (activeLang === "it" ? "1 giorno" : "1 day") : `${left} ${activeLang === "it" ? "giorni" : "days"}`)
      : (activeLang === "it" ? "scaduta" : "expired"))
    : "?";
  facts.push(stat(
    dayText,
    activeLang === "it" ? "alla scadenza della firma" : "until the signature expires",
    left < 7 ? "warn" : "",
  ));
  box.replaceChildren(...facts);
  box.classList.remove("pending");
  box.removeAttribute("aria-hidden");
  box.hidden = false;
}

const [ix, al] = await Promise.all([getJSON("/index.json"), getJSON("/aliases.json")]);
const validIx = validIndex(ix);
const validAl = validAliases(al);
showFacts(validIx, validAl);
hydrateBuilder(validAl);
showIndex(validIx);
showAliases(validAl);
window.addEventListener("lmget:lang", () => {
  showFacts(validIx, validAl);
  if (builderBadge && builderBadge.dataset.count) {
    builderBadge.textContent = `${builderBadge.dataset.count} ${activeLang === "it" ? "alias firmati" : "signed aliases"}`;
  }
  renderBuilder();
});
