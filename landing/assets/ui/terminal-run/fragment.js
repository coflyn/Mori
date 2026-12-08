import { loop } from "../ui.js";
export default function init(root, opts = {}) {
  const screen = root.querySelector("[data-term-screen]");
  const track = root.querySelector("[data-term-track]");
  const cmd = root.querySelector("[data-term-cmd]");
  const next = root.querySelector("[data-term-next]");
  const outs = [...root.querySelectorAll("[data-term-out]")];
  const typed = next && next.querySelector(".ui-term__typed");
  if (!screen || !track || !cmd || !next || !typed || !outs.length) return null;
  if (typeof opts.cmd === "string" && opts.cmd) cmd.textContent = opts.cmd;
  const text = cmd.textContent;
  const fresh = next.cloneNode(true);
  fresh.removeAttribute("data-term-next");
  const steps = outs.filter((o) => o.hasAttribute("data-term-step")).length || 1;
  const meter = (el, k) => {
    const bar = el.querySelector(".ui-term__bar");
    if (bar) bar.style.setProperty("--p", String(k / steps));
    const c = el.querySelector("[data-term-count]");
    if (c) {
      if (c.dataset.termText == null) c.dataset.termText = c.textContent;
      c.textContent = c.dataset.termText.replace(/\d+/, String(k));
    }
  };
  const ROW = 20;
  const pad = () => parseFloat(getComputedStyle(track).paddingTop) || 0;
  let added = [];
  const scroll = () => {
    const over = Math.max(0, track.offsetHeight - screen.clientHeight);
    const dy = Math.max(0, Math.ceil((over - 2) / ROW)) * ROW;
    track.style.transform = dy ? `translateY(${-dy}px)` : "";
    const top = dy + pad();
    for (const ln of track.children) ln.classList.toggle("is-gone", ln.offsetTop < top - 1);
  };
  const add = (el) => {
    el.classList.add("is-new");
    el.classList.remove("is-gone");
    el.removeAttribute("data-term-out");
    el.setAttribute("aria-hidden", "true");
    track.append(el);
    added.push(el);
    scroll();
  };
  const running = (el) => {
    const tick = el.querySelector(".ui-term__tick");
    if (!tick) return () => {
    };
    const wait = document.createElement("span");
    wait.className = "ui-term__wait";
    wait.innerHTML = '<i class="ui-spin"></i>';
    tick.replaceWith(wait);
    return () => {
      tick.classList.add("is-new");
      wait.replaceWith(tick);
    };
  };
  const reset = () => {
    added.forEach((el) => el.remove());
    added = [];
    const gone = [...track.querySelectorAll(".is-gone")];
    gone.forEach((el) => {
      el.style.transition = "none";
      el.classList.remove("is-gone");
    });
    track.style.transition = "none";
    track.style.transform = "";
    screen.style.height = "";
    typed.textContent = "";
    root.classList.remove("is-typing");
    next.classList.remove("is-ran");
    void track.offsetHeight;
    track.style.transition = "";
    gone.forEach((el) => {
      el.style.transition = "";
    });
  };
  const per = Math.max(50, Math.min(80, 800 / Math.max(1, text.length)));
  return loop(root, async (api) => {
    reset();
    screen.style.height = `${screen.offsetHeight}px`;
    await api.wait(160);
    root.classList.add("is-typing");
    let shown = 0;
    await api.tween(Math.round(per * text.length), (k2) => {
      const n = Math.min(text.length, Math.ceil(k2 * text.length));
      if (n !== shown) {
        shown = n;
        typed.textContent = text.slice(0, n);
      }
    }, (k2) => k2);
    root.classList.remove("is-typing");
    await api.wait(100);
    next.classList.add("is-ran");
    let bar = null, k = 0;
    for (const o of outs) {
      const c = o.cloneNode(true);
      if (o.hasAttribute("data-term-meter")) {
        bar = c;
        meter(c, 0);
      }
      if (o.hasAttribute("data-term-step")) {
        const finish = running(c);
        add(c);
        await api.wait(80);
        await api.wait(150);
        finish();
        if (bar) meter(bar, ++k);
        await api.wait(30);
      } else {
        add(c);
        if (c.textContent.trim()) await api.wait(o.hasAttribute("data-term-done") ? 260 : 100);
      }
    }
    add(fresh.cloneNode(true));
    await api.wait(400);
  }, { still: reset });
}
