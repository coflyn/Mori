// liquid.js: edge refraction and the water drop on the Classic navbar for the Liquid glass preset

const LENS_TARGETS =
  ".bottom-nav, .liquid-drop, #navDropupBtn, #navDropupMenu, #pasteBtn, .download-bubble-btn";

export function lensPixels(
  w: number,
  h: number,
  radius: number,
  { depth, shift, zoom }: { depth: number; shift: number; zoom: number },
) {
  const r = Math.min(radius, w / 2, h / 2);
  const max = shift + (zoom * Math.max(w, h)) / 2;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = r - corner - Math.min(Math.max(qx, qy), 0);
      let nx = 0;
      let ny = 0;
      if (corner > 0) {
        nx = (Math.max(qx, 0) / corner) * Math.sign(px);
        ny = (Math.max(qy, 0) / corner) * Math.sign(py);
      } else if (qx > qy) nx = Math.sign(px);
      else ny = Math.sign(py);
      const t = Math.min(1, Math.max(0, 1 - inside / depth));
      const bend = shift * (1 - Math.sqrt(1 - t * t));
      const i = (y * w + x) * 4;
      data[i] = 128 + (127 * (-nx * bend - px * zoom)) / max;
      data[i + 1] = 128 + (127 * (-ny * bend - py * zoom)) / max;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  return { data, scale: max * 2 };
}

let defs: Element | undefined;
let lensCount = 0;

function applyLens(el: HTMLElement) {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const size = `${w}x${h}x${radius}`;
  if (!w || !h || el.dataset.lensSize === size) return;
  el.dataset.lensSize = size;
  const isDrop = el.classList.contains("liquid-drop");
  const { data, scale } = lensPixels(
    w,
    h,
    radius,
    isDrop
      ? { depth: 13, shift: 12, zoom: 0.07 }
      : { depth: 16, shift: 20, zoom: 0 },
  );
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.putImageData(new ImageData(data, w, h), 0, 0);

  const id = (el.dataset.lensId ||= `liquidLens${++lensCount}`);
  document.getElementById(id)?.remove();
  defs!.insertAdjacentHTML(
    "beforeend",
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">
      <feImage href="${canvas.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`,
  );
  el.style.setProperty("--lens", `url(#${id})`);
}

function initDrop(nav: HTMLElement) {
  const drop = document.createElement("span");
  drop.className = "liquid-drop";
  drop.setAttribute("aria-hidden", "true");
  nav.append(drop);

  const items = [...nav.querySelectorAll<HTMLElement>(".nav-item")];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let x = 0;
  let vx = 0;
  let target = 0;
  let lift = 0;
  let vLift = 0;
  let pointer: number | null = null;
  let frame = 0;
  let last = 0;
  let skipClick = false;

  const center = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2;
  const activeItem = () => items.find((i) => i.classList.contains("active"));
  const draw = () => {
    const stretch = Math.min(Math.abs(vx) / 2600, 0.35);
    const size = 1 + lift * 0.3;
    drop.style.transform = `translateX(${x - drop.offsetWidth / 2}px) scale(${size * (1 + stretch)}, ${size * (1 - stretch * 0.6)})`;
  };

  const tick = (now: number) => {
    let left = Math.min((now - last) / 1000, 0.05);
    last = now;
    const liftTarget = pointer === null ? 0 : 1;
    for (; left > 0; left -= 1 / 240) {
      const dt = Math.min(left, 1 / 240);
      vx += ((target - x) * 420 - vx * 26) * dt;
      x += vx * dt;
      vLift += ((liftTarget - lift) * 340 - vLift * 17) * dt;
      lift += vLift * dt;
    }
    const resting =
      Math.abs(target - x) < 0.2 &&
      Math.abs(vx) < 4 &&
      Math.abs(liftTarget - lift) < 0.004 &&
      Math.abs(vLift) < 0.04;
    if (resting) {
      x = target;
      lift = liftTarget;
      vx = vLift = 0;
    }
    if (pointer === null && lift < 0.08) drop.classList.remove("lifted");
    draw();
    frame = resting ? 0 : requestAnimationFrame(tick);
  };

  const moveTo = (next: number, jump = false) => {
    target = next;
    if (jump || reduceMotion.matches || document.body.classList.contains("anim-off")) {
      x = next;
      lift = pointer === null ? 0 : 1;
      vx = vLift = 0;
      drop.classList.toggle("lifted", pointer !== null);
      draw();
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const settle = (jump?: boolean) => {
    const item = activeItem();
    if (item?.offsetWidth) moveTo(center(item), jump);
  };
  const follow = (e: PointerEvent) => {
    const box = nav.getBoundingClientRect();
    const min = center(items[0]);
    const max = center(items[items.length - 1]);
    const [lo, hi] = min < max ? [min, max] : [max, min];
    moveTo(Math.min(hi + 8, Math.max(lo - 8, e.clientX - box.left)));
  };

  nav.addEventListener("pointerdown", (e) => {
    if (pointer !== null || e.button || !document.body.classList.contains("glass-liquid")) return;
    pointer = e.pointerId;
    nav.setPointerCapture(pointer);
    drop.classList.add("lifted");
    follow(e);
  });
  nav.addEventListener("pointermove", (e) => {
    if (e.pointerId === pointer) follow(e);
  });
  nav.addEventListener("pointerup", (e) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    const at = e.clientX - nav.getBoundingClientRect().left;
    const item = items.reduce((a, b) =>
      Math.abs(center(b) - at) < Math.abs(center(a) - at) ? b : a,
    );
    item.click();
    // The browser may still send its own click after this one
    skipClick = true;
    setTimeout(() => (skipClick = false), 350);
    settle();
  });
  nav.addEventListener("pointercancel", () => {
    pointer = null;
    settle();
  });
  nav.addEventListener(
    "click",
    (e) => {
      if (!skipClick || !e.isTrusted || e.detail === 0) return;
      skipClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  nav.addEventListener("contextmenu", (e) => {
    if (document.body.classList.contains("glass-liquid")) e.preventDefault();
  });
  nav.addEventListener("dragstart", (e) => e.preventDefault());
  // A drag along the navbar must not also count as a page swipe
  nav.addEventListener("touchend", (e) => {
    if (document.body.classList.contains("glass-liquid")) e.stopPropagation();
  });

  new MutationObserver(() => pointer === null && settle()).observe(nav, {
    subtree: true,
    attributeFilter: ["class"],
  });
  new ResizeObserver(() => settle(true)).observe(nav);
}

// Corner Style changes the shape but not the size, so the resize observer does not see it
export function refreshLenses() {
  if (!defs) return;
  document.querySelectorAll<HTMLElement>(LENS_TARGETS).forEach(async (el) => {
    const transitions = el.getAnimations().filter((a) => a instanceof CSSTransition);
    await Promise.allSettled(transitions.map((a) => a.finished));
    applyLens(el);
  });
}

export function initLiquid() {
  const nav = document.querySelector<HTMLElement>(".bottom-nav");
  if (!nav || nav.querySelector(".liquid-drop")) return;
  initDrop(nav);

  // Only Chromium (Android WebView) runs SVG filters in backdrop-filter; iOS keeps the plain blur
  if (!/Chrome\//.test(navigator.userAgent)) return;
  document.body.insertAdjacentHTML(
    "beforeend",
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs></defs></svg>',
  );
  defs = document.body.lastElementChild!.firstElementChild!;
  const observer = new ResizeObserver((entries) =>
    entries.forEach((entry) => applyLens(entry.target as HTMLElement)),
  );
  document.querySelectorAll(LENS_TARGETS).forEach((el) => observer.observe(el));
}
