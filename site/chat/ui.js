// lmget.org's chat: the answers of /chat/<lang>.json through the pipeline the
// terminal chat and the gates use (prep.js, matcher.js, spell.js,
// session.js). No model and no server: it runs here, on files of this site.
// app.js imports this module the first time the form is touched. DOM APIs
// only: an answer is data, never HTML.

const SAFE_URL = /^(https:\/\/|\/(?!\/)|#)/;
const INLINE = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)|(https:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/g;
const KEEP = 20;

const STARTERS = {
  en: {
    label: "Suggested questions",
    items: [
      "Why not just use huggingface-cli?",
      "Why not just use ollama pull?",
      "Is lmget safe?",
      "Does lmget work offline?",
    ],
  },
  it: {
    label: "Domande suggerite",
    items: [
      "Perché non usare semplicemente huggingface-cli?",
      "Perché non usare semplicemente ollama pull?",
      "lmget è sicuro?",
      "lmget funziona offline?",
    ],
  },
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function link(text, href) {
  if (!SAFE_URL.test(href)) return document.createTextNode(text);
  const a = el("a", null, text);
  a.href = href;
  if (href.startsWith("https://")) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  return a;
}

function inline(parent, text) {
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) parent.append(text.slice(at, m.index));
    if (m[1] !== undefined) parent.append(el("code", null, m[1]));
    else if (m[2] !== undefined) parent.append(el("strong", null, m[2]));
    else if (m[3] !== undefined) parent.append(link(m[3], m[4]));
    else parent.append(link(m[5], m[5]));
    at = m.index + m[0].length;
  }
  if (at < text.length) parent.append(text.slice(at));
}

// the answers' markdown: fenced code (with copy button), "- " lists, paragraphs, and inline
export function render(md, lang = "en") {
  const out = document.createDocumentFragment();
  const lines = md.split("\n");
  const list = (l) => l.startsWith("- ");
  const fence = (l) => l.startsWith("```");
  for (let i = 0; i < lines.length; ) {
    if (fence(lines[i])) {
      const code = [];
      for (i++; i < lines.length && !fence(lines[i]); i++) code.push(lines[i]);
      i++;
      const text = code.join("\n");
      const wrap = el("div", "ask-code");
      const pre = el("pre");
      pre.tabIndex = 0;
      pre.append(el("code", null, text));
      const base = lang === "it" ? "Copia" : "Copy";
      const btn = el("button", "copy-button copy-mini ask-copy");
      btn.type = "button";
      btn.dataset.copy = text;
      btn.dataset.label = base;
      btn.append(el("span", "copy-label", base), el("span", "sr", ` ${text}`));
      const status = el("span", "sr", "");
      status.setAttribute("role", "status");
      wrap.append(pre, btn, status);
      out.append(wrap);
    } else if (list(lines[i])) {
      const ul = el("ul");
      for (; i < lines.length && list(lines[i]); i++) {
        const li = el("li");
        inline(li, lines[i].slice(2));
        ul.append(li);
      }
      out.append(ul);
    } else if (!lines[i].trim()) {
      i++;
    } else {
      const text = [];
      for (; i < lines.length && lines[i].trim() && !fence(lines[i]) && !list(lines[i]); i++) text.push(lines[i]);
      const p = el("p");
      inline(p, text.join(" "));
      out.append(p);
    }
  }
  return out;
}

export async function start(form, v) {
  for (const f of ["prep", "matcher", "spell", "session"]) await import(`/chat/${f}.js${v}`);
  const { ZeroMatcher: M, ZeroSpell: Spell, ZeroSession: S } = self;
  const get = async (path) => {
    const resp = await fetch(path + v);
    if (!resp.ok) throw new Error(`${path}: HTTP ${resp.status}`);
    return resp.json();
  };
  const input = form.querySelector(".ask-row input");
  const label = form.querySelector(".ask-row label");
  const button = form.querySelector(".ask-row button");
  const starters = form.querySelector(".ask-starters");
  const log = form.querySelector(".ask-log");
  const clearBtn = document.getElementById("ask-clear");

  const code = await get("/chat/code.json");
  const langs = {};
  let now = null;
  async function use(lang) {
    const target = lang === "it" ? "it" : "en";
    langs[target] ??= get(`/chat/${target}.json`).then((db) => ({ lang: target, db, talk: S.session(db, code, M, Spell) }));
    now = await langs[target];
    const c = now.db.config;
    form.lang = target;
    label.textContent = c.siteLabel;
    input.placeholder = c.sitePlaceholder;
    button.textContent = c.siteAsk;
    if (starters) {
      const s = STARTERS[target] || STARTERS.en;
      starters.setAttribute("aria-label", s.label);
      const btns = starters.querySelectorAll("button[data-starter]");
      btns.forEach((b, i) => {
        if (s.items[i]) b.textContent = s.items[i];
      });
    }
  }
  await use(document.documentElement.lang === "it" ? "it" : "en");
  window.addEventListener("lmget:lang", (event) => use(event.detail));

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      log.replaceChildren();
      log.hidden = true;
      if (starters) starters.hidden = false;
      clearBtn.hidden = true;
      input.focus();
    });
  }

  async function ask(text, forcedLang) {
    const q = text.trim().slice(0, 500);
    if (!q) return;
    if (forcedLang && forcedLang !== now.lang) await use(forcedLang);
    const { db, talk, lang } = now;
    const a = talk.answer(q);

    // Hide stale follow-up chip rows on previous turns so only the latest turn has follow-ups
    for (const prev of log.querySelectorAll(".ask-next")) prev.remove();

    const turn = el("article", "ask-turn");
    turn.lang = lang;

    const userRow = el("div", "ask-user");
    const bubble = el("p", "ask-q");
    bubble.append(el("span", "sr", db.config.siteYou + ": "), q);
    userRow.append(bubble);

    const botRow = el("div", "ask-bot");
    const badge = el("span", "ask-avatar", "✓");
    badge.setAttribute("aria-hidden", "true");
    const said = el("div", "ask-a");
    said.append(render(a.text, lang));
    botRow.append(badge, said);

    turn.append(userRow, botRow);

    if (a.suggest.length) {
      const next = el("div", "ask-next");
      next.append(el("span", "ask-next-label", db.config.suggestLabel.trim()));
      const chips = el("div", "ask-next-chips");
      for (const s of a.suggest) {
        const b = el("button", "ask-chip", s.question);
        b.type = "button";
        b.addEventListener("click", () => ask(s.question, lang));
        chips.append(b);
      }
      next.append(chips);
      turn.append(next);
    }

    log.append(turn);
    while (log.children.length > KEEP) log.firstElementChild.remove();
    log.hidden = false;
    if (starters) starters.hidden = true;
    if (clearBtn) clearBtn.hidden = false;
    log.scrollTop = log.scrollHeight;
  }

  return {
    ask,
    submit() {
      ask(input.value);
      input.value = "";
    },
  };
}
