const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const HERE = new URL("./", import.meta.url);
const kindOther = () => {
  const m = document.querySelector('meta[name="site-kind"]');
  return document.documentElement.dataset.type === "place" || !!m && m.content.trim().toLowerCase() === "other";
};
function nav() {
  const nav2 = document.querySelector(".nav");
  if (!nav2) return;
  const toggle = nav2.querySelector(".nav__toggle");
  const bars = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const cross = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const setOpen = (open) => {
    nav2.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-locked", open);
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.innerHTML = open ? cross : bars;
    }
  };
  toggle?.addEventListener("click", () => setOpen(!nav2.classList.contains("is-open")));
  nav2.querySelectorAll(".nav__item").forEach((item) => {
    if (!item.querySelector(".nav__menu")) return;
    let btn = item.querySelector(".nav__expand");
    if (!btn) {
      btn = document.createElement("button");
      btn.className = "nav__expand";
      btn.type = "button";
      btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      item.querySelector(".nav__link").after(btn);
    }
    const label = item.querySelector(".nav__link")?.textContent.trim() || "section";
    btn.setAttribute("aria-label", `Show ${label} links`);
    btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => {
      const open = !item.classList.contains("is-expanded");
      item.classList.toggle("is-expanded", open);
      btn.setAttribute("aria-expanded", String(open));
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (nav2.classList.contains("is-open")) {
      setOpen(false);
      toggle?.focus();
      return;
    }
    if (nav2.contains(document.activeElement)) document.activeElement.blur();
  });
  nav2.addEventListener("click", (e) => {
    if (nav2.classList.contains("is-open") && e.target.closest?.("a[href]")) setOpen(false);
  });
  window.matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
    if (e.matches) setOpen(false);
  });
}
function tabs() {
  const parts = (t) => (t.getAttribute("aria-controls") || "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)).filter(Boolean);
  document.querySelectorAll('[role="tablist"]').forEach((list) => {
    const tabs2 = [...list.querySelectorAll('[role="tab"]')];
    let first = true;
    const select = (tab, focus) => {
      tabs2.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        parts(t).forEach((el) => {
          const was = el.hidden;
          el.hidden = !on;
          if (on && was && !first && !reduced()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
        });
      });
      if (focus) tab.focus();
    };
    tabs2.forEach((t, i) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        select(tabs2[(i + d + tabs2.length) % tabs2.length], true);
      });
    });
    select(tabs2.find((t) => t.getAttribute("aria-selected") === "true") || tabs2[0]);
    first = false;
  });
}
function faq() {
  document.querySelectorAll(".faq details").forEach((d) => {
    d.open = true;
    d.addEventListener("toggle", () => {
      if (!d.open) d.open = true;
    });
    const s = d.querySelector(":scope > summary");
    if (s) s.addEventListener("click", (e) => e.preventDefault());
  });
}
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function daySet(text) {
  const t = String(text || "").toLowerCase().replace(/\bweekdays\b/g, "mon to fri").replace(/\bweekends?\b/g, "sat and sun");
  if (/\b(daily|every day|all week|mon(day)?\s*(?:-|–|to)\s*sun(day)?)\b/.test(t)) return new Set(DAYS);
  const hits = [...t.matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?/g)];
  if (!hits.length) return null;
  const set = new Set();
  for (let i = 0; i < hits.length; i++) {
    const a = DAYS.indexOf(hits[i][1]);
    const next = hits[i + 1];
    const between = next ? t.slice(hits[i].index + hits[i][0].length, next.index) : "";
    if (next && /^\s*(?:-|–|to|till|until|through)\s*$/.test(between)) {
      const b = DAYS.indexOf(next[1]);
      for (let d = a; ; d = (d + 1) % 7) {
        set.add(DAYS[d]);
        if (d === b) break;
      }
      i++;
    } else set.add(DAYS[a]);
  }
  return set;
}
function hours() {
  document.querySelectorAll("dl.hours").forEach((dl) => {
    dl.querySelectorAll(".is-today").forEach((el) => el.classList.remove("is-today"));
    const tz = dl.dataset.tz;
    if (!tz) return;
    let today;
    try {
      today = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(new Date()).slice(0, 3).toLowerCase();
    } catch {
      console.warn(`system.js: hours: unknown time zone ${tz}`);
      return;
    }
    for (const dt of dl.querySelectorAll("dt")) {
      const days = daySet(dt.dataset.days ? dt.dataset.days.replace(/,/g, " and ") : dt.textContent);
      if (!days?.has(today)) continue;
      dt.classList.add("is-today");
      for (let dd = dt.nextElementSibling; dd && dd.tagName === "DD"; dd = dd.nextElementSibling) dd.classList.add("is-today");
      break;
    }
  });
  openNow();
}
const DAY_NAMES = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
function openNow() {
  const outs = document.querySelectorAll("[data-open-now]");
  const dl = document.querySelector("dl.hours[data-tz]");
  if (!outs.length || !dl) return;
  if (dl.matches("[data-assumed]") || dl.querySelector("[data-assumed]")) return;
  let parts;
  try {
    parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: dl.dataset.tz }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  } catch {
    return;
  }
  const today = DAYS.indexOf(parts.weekday.slice(0, 3).toLowerCase());
  const nowMin = +parts.hour % 24 * 60 + +parts.minute;
  const span = (day) => {
    for (const dt of dl.querySelectorAll("dt")) {
      const days = daySet(dt.dataset.days ? dt.dataset.days.replace(/,/g, " and ") : dt.textContent);
      if (!days?.has(DAYS[day])) continue;
      const dd = dt.nextElementSibling;
      const m = dd && dd.tagName === "DD" && dd.textContent.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:to|-|–|until)\s*(\d{1,2})(?:[:.](\d{2}))?/);
      return m ? { open: +m[1] * 60 + (+m[2] || 0), close: +m[3] * 60 + (+m[4] || 0), from: m[1] + (m[2] ? ":" + m[2] : ""), to: m[3] + (m[4] ? ":" + m[4] : ":00") } : { closed: true };
    }
    return null;
  };
  const t = span(today);
  let text = null;
  if (t && !t.closed && nowMin >= t.open && nowMin < t.close) text = `Open now, until ${t.to}`;
  else {
    for (let k = 0; k < 8 && !text; k++) {
      const d = (today + k) % 7, s2 = span(d);
      if (!s2 || s2.closed || k === 0 && nowMin >= s2.open) continue;
      text = `Closed, opens ${k === 0 ? "today" : k === 1 ? "tomorrow" : DAY_NAMES[DAYS[d]]} at ${s2.from}`;
    }
  }
  if (text) outs.forEach((o) => {
    o.textContent = text;
  });
}
function forms() {
  document.querySelectorAll("form.form").forEach((form) => {
    form.noValidate = true;
    const status = form.querySelector("[data-form-status]");
    if (status && !status.hasAttribute("role") && !status.hasAttribute("aria-live")) status.setAttribute("role", "status");
    const say = (text) => {
      if (status) status.textContent = text || "";
    };
    const fields = [...form.elements].filter((el) => el.matches("input, select, textarea") && !/^(hidden|submit|button|reset|image)$/.test(el.type));
    const errOf = (el) => {
      const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
      let err = ids.map((id) => document.getElementById(id)).find((e) => e && e.classList.contains("field__error"));
      if (!err) {
        err = document.createElement("p");
        err.className = "field__error";
        err.hidden = true;
        err.id = `${el.id || el.name || "field"}-err-${Math.random().toString(36).slice(2, 7)}`;
        (el.closest(".field") || el.parentElement).append(err);
        el.setAttribute("aria-describedby", [...ids, err.id].join(" "));
      }
      if (!("text" in err.dataset)) err.dataset.text = err.textContent.trim();
      return err;
    };
    const check = (el) => {
      const ok = el.checkValidity();
      const err = errOf(el);
      if (ok) {
        el.removeAttribute("aria-invalid");
        err.hidden = true;
        return true;
      }
      el.setAttribute("aria-invalid", "true");
      err.textContent = err.dataset.text || el.dataset.error || el.validationMessage;
      err.hidden = false;
      return false;
    };
    fields.forEach((el) => el.addEventListener(el.matches("select") ? "change" : "input", () => {
      if (el.getAttribute("aria-invalid") === "true") check(el);
    }));
    form.addEventListener("submit", async (e) => {
      const bad = fields.filter((el) => !check(el));
      if (bad.length) {
        e.preventDefault();
        say(form.dataset.fix ? form.dataset.fix.replace("{n}", bad.length) : bad.length === 1 ? "1 field to fix." : `${bad.length} fields to fix.`);
        bad[0].focus();
        return;
      }
      say("");
      const endpoint = (form.dataset.endpoint || "").trim();
      if (!/^https?:\/\//.test(endpoint) && !endpoint.startsWith("/")) return;
      e.preventDefault();
      const button = form.querySelector('[type="submit"]');
      const wait = setTimeout(() => say(form.dataset.sending || "Sending"), 300);
      if (button) {
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
      }
      try {
        const res = await fetch(endpoint, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(String(res.status));
        clearTimeout(wait);
        form.reset();
        say(form.dataset.sent || "Sent.");
      } catch {
        clearTimeout(wait);
        say(form.dataset.failed || "Not sent: the connection failed. Your words are still here; try again.");
      } finally {
        if (button) {
          button.disabled = false;
          button.removeAttribute("aria-busy");
        }
      }
    });
  });
}
function peek() {
  document.querySelectorAll("[data-peek]").forEach((root) => {
    const rows = [...root.querySelectorAll("[data-peek-to]")];
    const pics = [...root.querySelectorAll("[data-peek-for]")];
    if (!rows.length || !pics.length) return;
    let cur = null;
    const show = (row) => {
      const pic = pics.find((p) => p.dataset.peekFor === row.dataset.peekTo);
      if (!pic || row === cur) return;
      cur = row;
      const wide = matchMedia("(min-width: 1024px)").matches;
      rows.forEach((r) => r.classList.toggle("is-on", wide && r === row));
      pics.forEach((p) => {
        p.hidden = p !== pic;
      });
    };
    pics.forEach((p) => {
      if (p.loading === "lazy") p.loading = "eager";
    });
    show(rows.find((r) => pics.some((p) => !p.hidden && p.dataset.peekFor === r.dataset.peekTo)) || rows[0]);
    rows.forEach((r) => {
      r.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") show(r);
      });
      r.addEventListener("focusin", () => show(r));
      r.addEventListener("click", (e) => {
        if (!e.target.closest("a, button, input, select, textarea")) show(r);
      });
    });
  });
}
function actionbar() {
  const bar = document.querySelector("body > nav.actionbar");
  if (!bar) return;
  const set = (shown) => {
    const v = shown ? "shown" : "hidden";
    if (bar.dataset.bar === v) return;
    bar.dataset.bar = v;
    bar.inert = !shown;
  };
  if (!("IntersectionObserver" in window)) {
    set(true);
    return;
  }
  set(false);
  const words = (el) => (el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().toLowerCase();
  const own = [...bar.querySelectorAll("a[href], button")];
  const hrefs = new Set(own.filter((a) => a.tagName === "A").map((a) => a.href));
  const labels = new Set(own.map(words).filter(Boolean));
  const twins = [...document.querySelectorAll("a[href], button")].filter((el) => !bar.contains(el) && (el.tagName === "A" && hrefs.has(el.href) || labels.has(words(el))));
  const hero = document.querySelector("main > :is(.hero, .section--hero)");
  const lead = hero ? hero.querySelector(".btn--primary") || hero.querySelector(".btn") || hero : null;
  let past = !lead;
  const onScreen = new Set();
  const update = () => {
    const show = past && !onScreen.size;
    if (!show && bar.contains(document.activeElement)) return;
    set(show);
  };
  if (lead) new IntersectionObserver((es) => {
    for (const e of es) past = !e.isIntersecting && e.boundingClientRect.top < 0;
    update();
  }).observe(lead);
  if (twins.length) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      update();
    }, { rootMargin: "0px 0px -64px 0px" });
    twins.forEach((t) => io.observe(t));
  }
  bar.addEventListener("focusout", () => setTimeout(update));
  update();
}
let probe;
function rgb(value) {
  value = (value || "").trim();
  if (!value) return null;
  probe = probe || document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return d[3] ? [d[0], d[1], d[2]] : null;
}
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const GROUNDS = ["sand", "sky", "sage"];
function groundTokens() {
  const html = document.documentElement;
  if (!html.dataset.ground) {
    const first = document.querySelector(".card [data-fx], .frame [data-fx], .frame[data-fx]");
    const root = getComputedStyle(html);
    const key = `${root.getPropertyValue("--p-bg")}${root.getPropertyValue("--p-accent")}`.replace(/\s/g, "");
    let h = 0;
    for (const c of key) h = h * 31 + c.charCodeAt(0) >>> 0;
    html.dataset.ground = first?.dataset.fx === "painterly-landscape" ? "painting" : GROUNDS[h % GROUNDS.length];
  }
  const cs = getComputedStyle(html);
  const t = (k) => cs.getPropertyValue(`--ground-${k}`).trim();
  return { bg: t("bg"), surface: t("surface"), ink: t("ink"), muted: t("muted"), accent: t("accent") };
}
function lightGrounds() {
  const g = groundTokens();
  document.querySelectorAll("[data-fx]").forEach((el) => {
    if (el.dataset.fxPalette) return;
    const band = el.matches(".frame--cta > .frame__fx");
    if (!band && !el.matches(".panel, .panel__screen, .frame")) return;
    const hue = rgb(getComputedStyle(el).getPropertyValue("--hue"));
    el.dataset.fxPalette = JSON.stringify({ ...g, ...hue ? { accent: hex(hue) } : {} });
    if (!band) el.style.backgroundColor = g.bg;
  });
}
function glowOnHover(fx, els) {
  for (const el of els) {
    let busy = false;
    const lap = async () => {
      if (busy || reduced()) return;
      busy = true;
      try {
        let params = {};
        try {
          params = JSON.parse(el.dataset.glowParams || "{}");
        } catch {
        }
        const c = await fx.mount(el, el.dataset.glow, { palette: fx.readPalette(el), params, seed: 2 });
        const r = el.getBoundingClientRect(), per = 2 * (r.width + r.height);
        await new Promise((res) => setTimeout(res, per / Math.max(40, Math.min(c.params?.speed || 400, per / 4)) * 1e3));
        el.classList.add("is-fading");
        await new Promise((res) => setTimeout(res, 650));
        c.destroy();
      } catch (e) {
        console.warn("system.js: glow", e);
      }
      el.classList.remove("is-fading");
      busy = false;
    };
    el.addEventListener("pointerenter", lap);
    el.addEventListener("focusin", lap);
    fx.load(el.dataset.glow).catch(() => {
    });
  }
}
async function visuals() {
  document.querySelectorAll('[data-fx="edge-glow"]').forEach((el) => {
    el.dataset.glow = "edge-glow";
    if (el.dataset.fxParams && !el.dataset.glowParams) el.dataset.glowParams = el.dataset.fxParams;
    el.removeAttribute("data-fx");
  });
  const grounds = [...document.querySelectorAll("[data-fx]")];
  const glows = [...document.querySelectorAll("[data-glow]")];
  const frags = [...document.querySelectorAll("[data-ui-load], [data-ui]")].filter((el) => !el.parentElement?.closest("[data-ui-load]"));
  if (!grounds.length && !frags.length && !glows.length) return;
  const phone = window.matchMedia("(max-width: 639px)").matches || kindOther();
  const box = (el) => el.closest(".frame, .panel__screen, .panel") || el;
  const moving = phone ? [] : grounds.filter((el) => el.closest(".hero, .section--hero") && !box(el).querySelector("[data-print], [data-scene]"));
  const live = (el) => moving.includes(el);
  const [fx, ui] = await Promise.all([
    grounds.length || glows.length ? import(new URL("effects/fx.js", HERE).href).then((m) => m.default) : null,
    import(new URL("ui/ui.js", HERE).href).then((m) => m.default)
  ]);
  const name = (el) => el.dataset.uiLoad || el.dataset.ui || "";
  const loops = (el) => !phone && !!el.closest("[data-ui-loop], [data-ui-cycles]");
  frags.forEach((el) => {
    if (!loops(el)) el.setAttribute("data-ui-still", "");
  });
  const opts = (el) => {
    try {
      return JSON.parse(el.dataset.uiOpts || "{}");
    } catch {
      return {};
    }
  };
  const run = (el) => (el.dataset.uiLoad ? ui.load(el, el.dataset.uiLoad, opts(el)) : ui.start(el)).catch((e) => console.warn(e));
  if (fx) lightGrounds();
  await Promise.all([
    fx && Promise.all(moving.map((el) => fx.mountAll(el))),
    fx && grounds.length && ui.grounds(document, fx, { skip: live }),
    ...frags.map(run)
  ]);
  if (fx && ui) moving.forEach((el) => {
    const c = fx.get(el);
    if (c) ui.pausable(el.closest(".panel__screen, .panel, .frame") || el, c);
  });
  if (fx && glows.length) glowOnHover(fx, glows);
}
function tone() {
  const c = rgb(getComputedStyle(document.documentElement).getPropertyValue("--p-bg"));
  if (!c) return;
  const lin = (v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  document.documentElement.dataset.tone = L < 0.18 ? "dark" : "light";
}
function pictures() {
  const html = document.documentElement;
  let broken = 0;
  const fail = (img) => {
    if (img.dataset.broken != null) return;
    img.dataset.broken = "";
    img.setAttribute("data-placeholder", "");
    html.dataset.broken = String(++broken);
    console.warn(`system.js: a picture did not load: ${img.currentSrc || img.src}`);
  };
  document.querySelectorAll("img").forEach((img) => {
    if (img.complete && img.getAttribute("src") && !img.naturalWidth) img.decode().catch(() => fail(img));
    else img.addEventListener("error", () => fail(img), { once: true });
  });
  const eager = () => document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
    img.loading = "eager";
  });
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  if (document.readyState === "complete") idle(eager);
  else window.addEventListener("load", () => idle(eager), { once: true });
}
const PLACEHOLDER = /\[[^\]\n]{1,60}\]|\((?:sample|placeholder|example)[^)]{0,30}\)|\bsample (?:figure|price|name|quote|number|photo|page)s?\b|\bplaceholder\b|\bnames and figures\b|\b(?:are|is) (?:examples?|illustrative|invented)\b|\bfor illustration\b|\b(?:made|drawn|rendered) in code\b|\bphotographs? (?:follow|to follow|coming)\b|\bto be replaced\b|[\w.+-]+@[\w-]+\.example\b|\bwww\.[\w-]+\.example\b/i;
function guards() {
  const html = document.documentElement;
  let n = 0;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (t) => t.parentElement?.closest("script, style, template, noscript") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (PLACEHOLDER.test(t.textContent)) {
      t.parentElement.setAttribute("data-placeholder", "");
      n++;
    }
  }
  document.querySelectorAll("img[alt]").forEach((img) => {
    if (PLACEHOLDER.test(img.alt)) {
      img.setAttribute("data-placeholder", "");
      n++;
    }
  });
  document.querySelectorAll(".figures-note").forEach((el) => {
    if (!el.hasAttribute("data-placeholder")) {
      el.setAttribute("data-placeholder", "");
      n++;
    }
  });
  if (n) html.dataset.placeholders = String(n);
  const seen = new Map();
  document.querySelectorAll("[data-fx]").forEach((el) => {
    if (el.closest(".nav")) return;
    const sec = el.closest("section, footer") || el;
    if (!seen.has(el.dataset.fx)) seen.set(el.dataset.fx, new Set());
    seen.get(el.dataset.fx).add(sec);
  });
  const repeat = [...seen].filter(([, s]) => s.size > 2).map(([id]) => id);
  if (repeat.length) {
    html.dataset.fxRepeat = repeat.join(" ");
    console.warn(`system.js: effect in more than two sections: ${repeat.join(", ")}`);
  }
}
async function moments() {
  if (!document.querySelector("[data-moment]")) return;
  const m = await import(new URL("moments/moments.js", HERE).href);
  await m.ready;
}
function init() {
  try {
    tone();
  } catch (e) {
    console.warn("system.js: tone", e);
  }
  nav();
  tabs();
  try {
    faq();
  } catch (e) {
    console.warn("system.js: faq", e);
  }
  try {
    hours();
  } catch (e) {
    console.warn("system.js: hours", e);
  }
  try {
    forms();
  } catch (e) {
    console.warn("system.js: forms", e);
  }
  try {
    peek();
  } catch (e) {
    console.warn("system.js: peek", e);
  }
  try {
    actionbar();
  } catch (e) {
    console.warn("system.js: actionbar", e);
    const b = document.querySelector("body > nav.actionbar");
    if (b) {
      b.dataset.bar = "always";
      b.inert = false;
    }
  }
  try {
    pictures();
  } catch (e) {
    console.warn("system.js: pictures", e);
  }
  try {
    guards();
  } catch (e) {
    console.warn("system.js: guards", e);
  }
  Promise.all([
    visuals().catch((e) => console.warn("system.js: visuals", e)),
    moments().catch((e) => console.warn("system.js: moments", e))
  ]).finally(() => {
    document.documentElement.dataset.ready = "1";
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
export default { init };
