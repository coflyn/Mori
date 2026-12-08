export default function(root, opts, lib) {
  root.classList.add("mo-io");
  if (lib.reduced()) {
    root.classList.add("is-done");
    return {};
  }
  const from = ["base", "surface", "inverse"].includes(opts.from) ? opts.from : "base";
  const at = Array.isArray(opts.at) && opts.at.length === 2 ? opts.at : [0.5, 0.5];
  const stage = document.createElement("div");
  stage.className = "mo-io__stage";
  stage.setAttribute("aria-hidden", "true");
  const cover = document.createElement("div");
  cover.className = "mo-io__cover";
  const ring = document.createElement("div");
  ring.className = "mo-io__ring";
  stage.append(cover, ring);
  root.append(stage);
  root.classList.add("is-live", `mo-io--${from}`);
  const bl = lib.blocks(root, [stage]);
  const remeasure = () => {
    bl.measure();
    s.update();
  };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(remeasure) : null;
  if (ro) ro.observe(root);
  if (lib.fontsReady) lib.fontsReady(1500).then(remeasure);
  let open = null;
  const s = lib.scrub(root, (p, r) => {
    const vh = innerHeight;
    const u = lib.clamp((vh * 0.98 - r.top) / (vh * 0.78));
    const t = 1 - (1 - u) * (1 - u);
    const sr = stage.getBoundingClientRect();
    const gx = sr.left - r.left, gy = sr.top - r.top, w = sr.width, h = sr.height;
    const v0 = Math.max(0, sr.top), v1 = Math.min(vh, sr.bottom);
    const cx = w * at[0], cy = v0 - sr.top + Math.max(0, v1 - v0) * at[1];
    const R = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 2;
    const rad = t * R;
    root.style.setProperty("--mo-cx", `${cx.toFixed(1)}px`);
    root.style.setProperty("--mo-cy", `${cy.toFixed(1)}px`);
    root.style.setProperty("--mo-r", `${rad.toFixed(1)}px`);
    const done = t >= 0.999;
    if (done !== open) {
      open = done;
      root.classList.toggle("is-open", done);
      if (done) bl.release();
    }
    if (done) return;
    const soft = Math.max(48, R * 0.12);
    bl.set((b) => {
      const x0 = b.l - gx, x1 = b.r - gx, y0 = b.t - gy, y1 = b.b - gy;
      const d = Math.hypot(Math.max(Math.abs(x0 - cx), Math.abs(x1 - cx)), Math.max(Math.abs(y0 - cy), Math.abs(y1 - cy)));
      return lib.ease.smooth(0, 1, (rad - d) / soft);
    });
  }, { mode: "view" });
  return { destroy() {
    s.destroy();
    if (ro) ro.disconnect();
    bl.release();
    stage.remove();
    root.classList.remove("is-live", "is-open", `mo-io--${from}`);
  } };
}
