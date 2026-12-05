// app/components/game/fx.ts — throwaway visual effects for the arena, done with the
// Web Animations API so they never trigger a React re-render during the 60 FPS loop.

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Square pixel particles flying out of a point. x / y are arena percentages
 * (x from the left, y from the bottom), the same units the physics uses.
 */
export function burst(
  arena: HTMLElement | null,
  x: number,
  y: number,
  { color = "#01E4FF", count = 18, spread = 70, size = 6, up = 0 }: { color?: string; count?: number; spread?: number; size?: number; up?: number } = {},
) {
  if (!arena || reduced()) return;
  for (let i = 0; i < count; i++) {
    const p = document.createElement("div");
    const s = size * (0.5 + Math.random());
    Object.assign(p.style, {
      position: "absolute",
      left: `${x}%`,
      bottom: `${y}%`,
      width: `${s}px`,
      height: `${s}px`,
      background: color,
      boxShadow: `0 0 6px ${color}`,
      zIndex: "25",
      pointerEvents: "none",
    });
    arena.appendChild(p);
    const ang = Math.random() * Math.PI * 2;
    const dist = spread * (0.4 + Math.random() * 0.8);
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist - up;
    p.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy + 30}px) scale(0.2)`, opacity: 0 },
      ],
      { duration: 450 + Math.random() * 350, easing: "cubic-bezier(.2,.7,.4,1)" },
    ).onfinish = () => p.remove();
  }
}

/**
 * Little symbols rising over a figure's head (emotes): a heart for a wave, notes for a dance.
 * x / y are arena percentages of the spot above the head.
 */
export function floatIcon(arena: HTMLElement | null, x: number, y: number, kind: "heart" | "notes") {
  if (!arena) return;
  const glyphs = kind === "heart" ? ["♥"] : ["♪", "♫", "♪"];
  const color = kind === "heart" ? "#fe2c96" : "#01e4ff";
  glyphs.forEach((g, i) => {
    const el = document.createElement("div");
    el.textContent = g;
    Object.assign(el.style, {
      position: "absolute",
      left: `${x}%`,
      bottom: `${y}%`,
      transform: "translateX(-50%)",
      color,
      fontSize: kind === "heart" ? "22px" : "16px",
      lineHeight: "1",
      textShadow: `0 0 8px ${color}`,
      zIndex: "26",
      pointerEvents: "none",
      fontFamily: "monospace",
    });
    arena.appendChild(el);
    if (reduced()) {
      setTimeout(() => el.remove(), 900);
      return;
    }
    const side = kind === "notes" ? (i - 1) * 14 : 0;
    el.animate(
      [
        { transform: "translate(-50%, 0) scale(0.6)", opacity: 0 },
        { transform: `translate(calc(-50% + ${side * 0.4}px), -14px) scale(1.15)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${side}px), -46px) scale(1)`, opacity: 0 },
      ],
      { duration: 1100, delay: i * 160, easing: "ease-out", fill: "backwards" },
    ).onfinish = () => el.remove();
  });
}

/** Short camera shake on any element. */
export function shake(el: HTMLElement | null, strength = 8) {
  if (!el || reduced()) return;
  const k = (n: number) => `translate(${(Math.random() - 0.5) * n}px, ${(Math.random() - 0.5) * n}px)`;
  el.animate(
    [{ transform: k(strength) }, { transform: k(strength) }, { transform: k(strength * 0.6) }, { transform: k(strength * 0.3) }, { transform: "none" }],
    { duration: 280, easing: "steps(5)" },
  );
}

/** Full-panel colour flash. */
export function flash(el: HTMLElement | null, color = "rgba(1,228,255,0.35)") {
  if (!el) return;
  const f = document.createElement("div");
  Object.assign(f.style, { position: "absolute", inset: "0", background: color, zIndex: "26", pointerEvents: "none" });
  el.appendChild(f);
  f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced() ? 1 : 420, easing: "ease-out" }).onfinish = () => f.remove();
}

/** Confetti over the whole screen (victory). */
export function confetti(count = 90) {
  if (typeof document === "undefined" || reduced()) return;
  const colors = ["#FDE047", "#FE2C96", "#01E4FF", "#ffffff"];
  const layer = document.createElement("div");
  Object.assign(layer.style, { position: "fixed", inset: "0", zIndex: "70", pointerEvents: "none", overflow: "hidden" });
  document.body.appendChild(layer);
  let left = count;
  for (let i = 0; i < count; i++) {
    const p = document.createElement("div");
    const s = 6 + Math.random() * 8;
    Object.assign(p.style, {
      position: "absolute",
      left: `${Math.random() * 100}%`,
      top: "-20px",
      width: `${s}px`,
      height: `${s * (0.6 + Math.random())}px`,
      background: colors[i % colors.length],
    });
    layer.appendChild(p);
    const drift = (Math.random() - 0.5) * 240;
    p.animate(
      [
        { transform: "translate(0,0) rotate(0deg)" },
        { transform: `translate(${drift}px, ${window.innerHeight + 60}px) rotate(${720 * (Math.random() - 0.5)}deg)` },
      ],
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 600, easing: "cubic-bezier(.3,.1,.6,1)" },
    ).onfinish = () => {
      p.remove();
      if (--left === 0) layer.remove();
    };
  }
}

/**
 * Dust puffs at the feet: a small one when jumping, a bigger one when landing (`strength` 0..1 from the
 * fall speed). Puffs roll sideways along the floor and fade. x / y are arena percentages of the feet.
 */
export function dust(arena: HTMLElement | null, x: number, y: number, kind: "jump" | "land", strength = 0.5) {
  if (!arena || reduced()) return;
  const n = kind === "jump" ? 5 : 4 + Math.round(strength * 6);
  for (let i = 0; i < n; i++) {
    const p = document.createElement("div");
    const side = i % 2 === 0 ? -1 : 1;
    const s = (kind === "jump" ? 5 : 6 + strength * 6) * (0.6 + Math.random() * 0.7);
    Object.assign(p.style, {
      position: "absolute",
      left: `${x}%`,
      bottom: `${y}%`,
      width: `${s}px`,
      height: `${s}px`,
      marginLeft: `${-s / 2}px`,
      background: "rgba(214,222,240,0.75)",
      boxShadow: "0 0 4px rgba(214,222,240,0.5)",
      borderRadius: "2px",
      zIndex: "19",
      pointerEvents: "none",
    });
    arena.appendChild(p);
    const dx = side * (8 + Math.random() * (kind === "jump" ? 14 : 18 + strength * 22));
    const dy = -(2 + Math.random() * (kind === "jump" ? 6 : 8));
    p.animate(
      [
        { transform: "translate(0,0) scale(0.6)", opacity: 0.9 },
        { transform: `translate(${dx}px, ${dy}px) scale(1.25)`, opacity: 0 },
      ],
      { duration: 320 + Math.random() * 260, easing: "cubic-bezier(.15,.8,.35,1)" },
    ).onfinish = () => p.remove();
  }
}

/**
 * A door opening: steam bursting out at both sides of its foot and sparks falling from the frame.
 * x = the door's centre, y = its floor (arena percentages).
 */
export function doorOpenFx(arena: HTMLElement | null, x: number, y: number, tint = "#01E4FF") {
  if (!arena || reduced()) return;
  const add = (style: Partial<CSSStyleDeclaration>) => {
    const el = document.createElement("div");
    Object.assign(el.style, { position: "absolute", pointerEvents: "none", zIndex: "21", ...style });
    arena.appendChild(el);
    return el;
  };
  // steam: big soft puffs rolling sideways and up
  for (let i = 0; i < 12; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const s = 14 + Math.random() * 18;
    const el = add({
      left: `${x}%`,
      bottom: `${y + Math.random() * 3}%`,
      width: `${s}px`,
      height: `${s}px`,
      marginLeft: `${-s / 2}px`,
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(235,242,255,0.75), rgba(235,242,255,0) 70%)",
    });
    const dx = side * (20 + Math.random() * 40);
    const dy = -(18 + Math.random() * 50);
    el.animate(
      [
        { transform: "translate(0,0) scale(0.5)", opacity: 0.9 },
        { transform: `translate(${dx}px, ${dy}px) scale(1.8)`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 600, delay: Math.random() * 120, easing: "cubic-bezier(.1,.7,.3,1)", fill: "backwards" },
    ).onfinish = () => el.remove();
  }
  // sparks: short bright streaks falling from the top of the frame
  for (let i = 0; i < 14; i++) {
    const el = add({
      left: `${x + (Math.random() - 0.5) * 6}%`,
      bottom: `${y + 8 + Math.random() * 3}%`,
      width: "2px",
      height: `${4 + Math.random() * 5}px`,
      background: i % 3 === 0 ? tint : "#fde047",
      boxShadow: `0 0 6px ${i % 3 === 0 ? tint : "#fde047"}`,
    });
    const dx = (Math.random() - 0.5) * 70;
    const dy = 30 + Math.random() * 60;
    el.animate(
      [
        { transform: "translate(0,0)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
      ],
      { duration: 380 + Math.random() * 380, easing: "cubic-bezier(.4,0,1,1)" },
    ).onfinish = () => el.remove();
  }
}

/**
 * Head hitting the underside of a steel block. x / y = the contact point (arena percentages), `strength`
 * 0..1 from the upward speed. Layers: a white impact streak along the underside, sparks skidding along
 * it and then dropping, grit shaken loose from the ceiling, and the block itself jolting up and back.
 */
export function ceilingImpact(arena: HTMLElement | null, x: number, y: number, strength: number, block?: HTMLElement | null) {
  if (!arena || reduced()) return;
  const s = Math.max(0.15, Math.min(1, strength));
  const k = Math.max(0.6, arena.clientWidth / 600); // sizes scale with the arena
  const px = (n: number) => `${(n * k).toFixed(1)}px`;
  const add = (style: Partial<CSSStyleDeclaration>) => {
    const el = document.createElement("div");
    Object.assign(el.style, { position: "absolute", pointerEvents: "none", zIndex: "24", left: `${x}%`, bottom: `${y}%`, ...style });
    arena.appendChild(el);
    return el;
  };
  // flash right at the contact point
  const glow = add({
    width: px(26),
    height: px(26),
    marginLeft: px(-13),
    marginBottom: px(-13),
    borderRadius: "50%",
    background: "radial-gradient(circle, rgba(255,255,255,0.95) 0 18%, rgba(1,228,255,0.45) 40%, rgba(1,228,255,0) 70%)",
  });
  glow.animate(
    [
      { transform: "scale(0.4)", opacity: 1 },
      { transform: `scale(${1 + s * 0.8})`, opacity: 0 },
    ],
    { duration: 180, easing: "ease-out" },
  ).onfinish = () => glow.remove();
  // impact streak hugging the underside
  const streak = add({
    width: px(34),
    height: px(2.5),
    marginLeft: px(-17),
    marginBottom: px(-1),
    background: "#fff",
    boxShadow: "0 0 8px #fff, 0 0 14px #01E4FF",
  });
  streak.animate(
    [
      { transform: "scaleX(0.3)", opacity: 1 },
      { transform: `scaleX(${1.4 + s})`, opacity: 0 },
    ],
    { duration: 200, easing: "cubic-bezier(.1,.8,.3,1)" },
  ).onfinish = () => streak.remove();
  // sparks: skid sideways along the ceiling, then fall
  const sparks = 4 + Math.round(s * 8);
  for (let i = 0; i < sparks; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const hot = i % 3 !== 0;
    const c = hot ? "#fde047" : "#ffffff";
    const el = add({ width: px(3), height: px(3), background: c, boxShadow: `0 0 ${px(6)} ${c}` });
    const skid = side * (8 + Math.random() * (14 + s * 30)) * k;
    const drop = (22 + Math.random() * (20 + s * 40)) * k;
    el.animate(
      [
        { transform: "translate(0,0) scale(1.4)", opacity: 1 },
        { transform: `translate(${skid}px, ${2 + Math.random() * 3}px) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${skid * 1.25}px, ${drop}px) scale(0.6)`, opacity: 0 },
      ],
      { duration: 380 + Math.random() * 320, easing: "cubic-bezier(.3,0,.9,.6)" },
    ).onfinish = () => el.remove();
  }
  // grit / dust drifting down from the ceiling
  const grit = 2 + Math.round(s * 5);
  for (let i = 0; i < grit; i++) {
    const sz = 2 + Math.random() * 2.5;
    const el = add({
      width: px(sz),
      height: px(sz),
      marginLeft: px((Math.random() - 0.5) * 40),
      background: "rgba(190,200,220,0.85)",
    });
    el.animate(
      [
        { transform: "translate(0,0)", opacity: 0 },
        { transform: "translate(0, 4px)", opacity: 0.9, offset: 0.15 },
        { transform: `translate(${px((Math.random() - 0.5) * 16)}, ${px(40 + Math.random() * 50)})`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 600, delay: 40 + Math.random() * 160, easing: "cubic-bezier(.5,0,.9,.7)", fill: "backwards" },
    ).onfinish = () => el.remove();
  }
  // the block takes the hit: a tiny jolt up and a flash along its edges
  block?.animate(
    [
      { transform: "translateY(0)", filter: "brightness(1)" },
      { transform: `translateY(-${1 + s * 2}px)`, filter: `brightness(${1.3 + s * 0.5})`, offset: 0.3 },
      { transform: "translateY(0)", filter: "brightness(1)" },
    ],
    { duration: 170, easing: "ease-out" },
  );
  if (s > 0.55) shake(arena, 2 + s * 3);
}

/**
 * The sprite bursts into its own pixels: every few canvas pixels become a square that flies out and
 * falls. `hit` tints the first moment hot pink (a hazard), otherwise it is a calm dissolve (manual R).
 */
export function shatter(arena: HTMLElement | null, sprite: HTMLElement | null, facingLeft: boolean, hit = true) {
  if (!arena || !sprite || reduced()) return;
  const canvas = sprite.querySelector("canvas");
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  const a = arena.getBoundingClientRect();
  const c = canvas.getBoundingClientRect();
  if (!a.width || !c.width) return;
  const cw = canvas.width;
  const ch = canvas.height;
  let data: Uint8ClampedArray;
  try {
    // a custom skin's texture comes from the API origin, which taints the canvas: then there is nothing to read
    data = ctx.getImageData(0, 0, cw, ch).data;
  } catch {
    if (hit) flash(arena, "rgba(254,44,150,0.18)");
    return;
  }
  const step = 2;
  const sx = c.width / cw;
  const sy = c.height / ch;
  const cx = c.left + c.width / 2;
  const cy = c.top + c.height / 2;
  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      const i = (y * cw + x) * 4;
      if (data[i + 3] < 120) continue;
      const color = `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`;
      const vx = facingLeft ? cw - step - x : x;
      const left = c.left + vx * sx - a.left;
      const top = c.top + y * sy - a.top;
      const el = document.createElement("div");
      Object.assign(el.style, {
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${sx * step}px`,
        height: `${sy * step}px`,
        background: color,
        zIndex: "24",
        pointerEvents: "none",
      });
      arena.appendChild(el);
      const dx = left + a.left - cx + sx;
      const dy = top + a.top - cy + sy;
      const len = Math.hypot(dx, dy) || 1;
      const force = (hit ? 26 : 12) + Math.random() * (hit ? 40 : 18);
      const ox = (dx / len) * force + (Math.random() - 0.5) * 12;
      const oy = (dy / len) * force - (hit ? 14 : 4) - Math.random() * 10;
      el.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1, filter: hit ? "brightness(2.2) saturate(0.3)" : "brightness(1.4)" },
          { transform: `translate(${ox * 0.7}px, ${oy * 0.7}px) scale(0.9)`, opacity: 1, filter: "brightness(1.2)", offset: 0.35 },
          { transform: `translate(${ox}px, ${oy + 45 + Math.random() * 30}px) scale(0.3)`, opacity: 0, filter: "brightness(1)" },
        ],
        { duration: 520 + Math.random() * 260, easing: "cubic-bezier(.2,.6,.6,1)" },
      ).onfinish = () => el.remove();
    }
  }
  if (hit) flash(arena, "rgba(254,44,150,0.18)");
}

/**
 * Teleport beam at a respawn point (x = the feet centre, y = the floor; arena percentages): a column of
 * light drops in, a ring flashes at the floor, and the sprite is rebuilt from the feet up inside it.
 */
export function teleportIn(arena: HTMLElement | null, sprite: HTMLElement | null, x: number, y: number) {
  if (!arena) return;
  if (reduced()) return;
  const beam = document.createElement("div");
  Object.assign(beam.style, {
    position: "absolute",
    left: `${x}%`,
    bottom: `${y}%`,
    width: "5%",
    height: `${Math.min(26, 100 - y)}%`,
    transform: "translateX(-50%)",
    transformOrigin: "50% 100%",
    background:
      "linear-gradient(90deg, rgba(1,228,255,0) 0%, rgba(1,228,255,0.35) 30%, rgba(255,255,255,0.9) 50%, rgba(1,228,255,0.35) 70%, rgba(1,228,255,0) 100%)",
    maskImage: "linear-gradient(to top, #000 0%, #000 45%, transparent 100%)",
    zIndex: "22",
    pointerEvents: "none",
  });
  arena.appendChild(beam);
  beam.animate(
    [
      { transform: "translateX(-50%) scale(0.15, 0)", opacity: 0 },
      { transform: "translateX(-50%) scale(0.6, 1)", opacity: 1, offset: 0.25 },
      { transform: "translateX(-50%) scale(1, 1)", opacity: 0.9, offset: 0.6 },
      { transform: "translateX(-50%) scale(0, 1)", opacity: 0 },
    ],
    { duration: 520, delay: 120, easing: "ease-out", fill: "backwards" },
  ).onfinish = () => beam.remove();
  const ring = document.createElement("div");
  Object.assign(ring.style, {
    position: "absolute",
    left: `${x}%`,
    bottom: `${y}%`,
    width: "10%",
    height: "2.4%",
    transform: "translate(-50%, 50%)",
    borderRadius: "50%",
    border: "2px solid #9ff3ff",
    boxShadow: "0 0 12px #01E4FF, inset 0 0 8px #01E4FF",
    zIndex: "22",
    pointerEvents: "none",
  });
  arena.appendChild(ring);
  ring.animate(
    [
      { transform: "translate(-50%, 50%) scale(0.2)", opacity: 0 },
      { transform: "translate(-50%, 50%) scale(1)", opacity: 1, offset: 0.4 },
      { transform: "translate(-50%, 50%) scale(1.6)", opacity: 0 },
    ],
    { duration: 480, delay: 260, easing: "ease-out", fill: "backwards" },
  ).onfinish = () => ring.remove();
  // the figure is rebuilt from the feet up, glowing white, then settles to its colours
  sprite?.animate(
    [
      { opacity: 0, clipPath: "inset(100% 0 0 0)", filter: "brightness(3) saturate(0)" },
      { opacity: 0, clipPath: "inset(100% 0 0 0)", filter: "brightness(3) saturate(0)", offset: 0.4 },
      { opacity: 1, clipPath: "inset(0 0 0 0)", filter: "brightness(2.2) saturate(0.4)", offset: 0.8 },
      { opacity: 1, clipPath: "inset(0 0 0 0)", filter: "brightness(1) saturate(1)" },
    ],
    { duration: 460, easing: "linear" },
  );
}

/** Quick zoom punch of a whole arena (door opened). */
export function punch(el: HTMLElement | null) {
  if (!el || reduced()) return;
  el.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.022)", offset: 0.3 }, { transform: "scale(1)" }],
    { duration: 220, easing: "cubic-bezier(.2,.9,.3,1)" },
  );
}
