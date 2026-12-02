// app/game/physics.ts
// Local player physics (units: % of one arena panel, per 60 FPS frame). Pure: no React, no DOM.
import {
  DEFAULT_HAZARD_H,
  GROUND_Y,
  blinkSolid,
  hazardPos,
  platPos,
  type DoorDef,
  type MapDef,
  type PlatformDef,
} from "./maps";

export const GRAVITY = 0.038;
export const MOVE_SPEED = 0.42;
export const JUMP_FORCE = 1.08; // peak ~14.8 units
export const FRICTION = 0.82;
export const ICE_FRICTION = 0.965;
export const ICE_MAX_SPEED = 0.7;
export const CHAR_W = 6;
export const CHAR_H = 11;
export const PLATFORM_H = 2.6;
/** Extra thickness under a fixed platform's top: the block is solid down to `blockBottom`. */
export const PLATFORM_DEPTH = 0.8;
/** how much narrower than the sprite the collision box is, at the head and at the sides */
export const HEAD_INSET = 1.6;
export const SIDE_INSET = 1.2;
/**
 * Corner correction (as in Celeste / Mario): when only the edge of the head clips a ceiling, the player is
 * slid sideways past it instead of being stopped, so jumping up through a gap never snags on its rim.
 */
export const CORNER_NUDGE = 2.2;
/** Letting go of jump while still rising caps the upward speed: tap = short hop (~4.5), hold = full jump. */
export const JUMP_CUT_VY = 0.58;
/** A jump pressed this many frames before landing still happens on landing. */
export const JUMP_BUFFER = 7;
/** Frames the player is frozen while being teleported back after a hazard. */
export const RESPAWN_FREEZE = 27;
export const DOOR_W = 6.5;
export const DOOR_H = 10;
export const BARRIER_H = 18; // taller than a jump, so a locked door cannot be hopped over
export const DOORS = 4;

const CRUMBLE_AFTER = 0.55; // seconds standing before it breaks
const CRUMBLE_RESPAWN = 2.5; // seconds until it is back

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isGrounded: boolean;
  facingLeft: boolean;
  respawnX: number;
  respawnY: number;
  coyote: number;
  riding: number; // index of the platform stood on last frame, -1 = none
  surface: PlatformDef | null;
  bounced: number; // frames since the last bounce-pad launch (for a tiny squash effect)
  bumped: number; // frames since the head last hit a ceiling (cosmetic squash)
  landed: number; // frames since a hard landing (cosmetic squash)
  landPow: number; // 0..1 how hard that landing was
  jumpHeld: boolean; // a player jump is rising and the key is still down (variable jump height)
  jumpPrev: boolean; // jump key state last frame (to see a fresh press)
  jumpBuf: number; // frames left in which a fresh press still counts (jump buffering)
  frozen: number; // frames of no control left (respawn teleport, door hit-stop)
}

export function createPlayer(map: MapDef): PlayerState {
  return {
    x: map.start.x,
    y: map.start.y,
    vx: 0,
    vy: 0,
    isGrounded: true,
    facingLeft: false,
    respawnX: map.start.x,
    respawnY: map.start.y,
    coyote: 0,
    riding: -1,
    surface: null,
    bounced: 99,
    bumped: 99,
    landed: 99,
    landPow: 0,
    jumpHeld: false,
    jumpPrev: false,
    jumpBuf: 0,
    frozen: 0,
  };
}

/** Per-player state of crumbling platforms (index -> timing), in world seconds. */
export type CrumbleState = Map<number, { stood: number; brokenUntil: number }>;

export function platformSolid(p: PlatformDef, i: number, t: number, crumble: CrumbleState): boolean {
  if (p.kind === "blink") return blinkSolid(p, t);
  if (p.kind === "crumble") return (crumble.get(i)?.brokenUntil ?? 0) <= t;
  return true;
}

/** Respawn point just past a door once it is open. */
export function doorRespawn(d: DoorDef): { x: number; y: number } {
  return d.exit === "left" ? { x: d.x - CHAR_W - 1, y: d.y } : { x: d.x + DOOR_W + 1, y: d.y };
}

export interface Input {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface StepResult {
  hitHazard: boolean;
  /** jumped into the underside of a solid block this frame (for a bump sound) */
  bumpedHead: boolean;
  /** how hard (upward speed at impact, 0..~1.3) and which platform index was hit; -1 when none */
  bumpSpeed: number;
  bumpBlock: number;
  /** -1 / +1 when a corner correction slid the player past a ceiling edge this frame, else 0 */
  nudged: number;
  nearDoor: number | null;
  atExit: boolean;
}

/**
 * Advances the player by `dt` frames. `t` / `tPrev` are world seconds now / last frame
 * (moving parts are a function of time, so riders are carried by the platform's delta).
 */
export function stepPlayer(
  p: PlayerState,
  input: Input,
  map: MapDef,
  unlocked: number[],
  crumble: CrumbleState,
  t: number,
  tPrev: number,
  dt: number,
): StepResult {
  const plats = map.platforms;

  // 0. Frozen (being teleported back, or a door hit-stop): nothing moves, nothing hits
  if (p.frozen > 0) {
    p.frozen = Math.max(0, p.frozen - dt);
    p.jumpPrev = input.jump;
    p.vx = 0;
    return { hitHazard: false, bumpedHead: false, bumpSpeed: 0, bumpBlock: -1, nudged: 0, nearDoor: null, atExit: false };
  }

  // 1. Carried by the platform we stood on (moving blocks, lifts) and pushed by belts
  if (p.riding >= 0 && p.isGrounded) {
    const rp = plats[p.riding];
    if (rp.move) {
      const a = platPos(rp, tPrev);
      const b = platPos(rp, t);
      p.x += b.x - a.x;
      p.y += b.y - a.y;
    }
    if (rp.kind === "conveyor") p.x += (rp.push ?? 0) * dt;
  }

  // 2. Input
  const onIce = p.isGrounded && p.surface?.kind === "ice";
  const accel = MOVE_SPEED * 0.25 * (onIce ? 0.45 : 1);
  if (input.left) {
    p.vx -= accel * dt;
    p.facingLeft = true;
  }
  if (input.right) {
    p.vx += accel * dt;
    p.facingLeft = false;
  }
  const fresh = input.jump && !p.jumpPrev;
  p.jumpPrev = input.jump;
  if (fresh) p.jumpBuf = JUMP_BUFFER;
  else p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  if ((input.jump || p.jumpBuf > 0) && (p.isGrounded || p.coyote > 0)) {
    p.vy = JUMP_FORCE;
    p.isGrounded = false;
    p.coyote = 0;
    p.jumpBuf = 0;
    p.jumpHeld = true;
  }
  // variable height: released while still rising -> cut the jump short (once)
  if (p.jumpHeld && !input.jump) {
    if (p.vy > JUMP_CUT_VY) p.vy = JUMP_CUT_VY;
    p.jumpHeld = false;
  }
  if (p.vy <= 0) p.jumpHeld = false;

  p.vx *= Math.pow(onIce ? ICE_FRICTION : FRICTION, dt);
  if (onIce) p.vx = Math.max(-ICE_MAX_SPEED, Math.min(ICE_MAX_SPEED, p.vx));
  p.vy -= GRAVITY * dt;

  const prevX = p.x;
  const prevY = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (p.x < 1) {
    p.x = 1;
    p.vx = 0;
  }
  if (p.x > 100 - CHAR_W - 1) {
    p.x = 100 - CHAR_W - 1;
    p.vx = 0;
  }

  // 3. A locked door is a solid wall from both sides (US-13)
  for (const cp of map.doors) {
    if (unlocked.includes(cp.num)) continue;
    const left = cp.x;
    const right = cp.x + DOOR_W;
    // the wall stands ON the door's floor: someone jumping on the floor below is not touching it
    const sameHeight = p.y < cp.y + BARRIER_H && p.y >= cp.y - 1;
    if (sameHeight && p.x + CHAR_W > left && p.x < right) {
      if (prevX + CHAR_W <= left + 0.01) {
        p.x = left - CHAR_W;
        p.vx = Math.min(p.vx, 0);
      } else if (prevX >= right - 0.01) {
        p.x = right;
        p.vx = Math.max(p.vx, 0);
      } else if (cp.exit === "left") {
        // entered the wall from below (jumping up under the door): back to the locked side
        p.x = right;
      } else {
        p.x = left - CHAR_W;
      }
    }
  }

  let bumpedHead = false;
  let bumpSpeed = 0;
  let bumpBlock = -1;
  let nudged = 0;
  // 4a. Fixed blocks are solid: bump your head on the underside, stop at the sides. The collision box
  // is a little narrower than the sprite (like most platformers), so tight gaps don't snag.
  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (!isSolidBlock(plat)) continue;
    const top = plat.y;
    const bot = blockBottom(plat);
    const l = plat.x;
    const r = plat.x + plat.w;
    const overY = p.y < top - EPS && p.y + CHAR_H > bot + EPS;
    const prevOverY = prevY < top - EPS && prevY + CHAR_H > bot + EPS;
    const sideX = p.x + CHAR_W - SIDE_INSET > l && p.x + SIDE_INSET < r;
    const prevSideX = prevX + CHAR_W - SIDE_INSET > l + EPS && prevX + SIDE_INSET < r - EPS;
    if (overY && prevOverY && sideX && !prevSideX) {
      if (prevX + CHAR_W - SIDE_INSET <= l + EPS) {
        p.x = l - CHAR_W + SIDE_INSET;
        p.vx = Math.min(p.vx, 0);
      } else {
        p.x = r - SIDE_INSET;
        p.vx = Math.max(p.vx, 0);
      }
      continue;
    }
    if (hitsCeiling(p.x, p.y, prevY, p.vy, plat)) {
      // only a corner clipped the rim: slide out sideways and keep the jump going
      const slideLeft = -(p.x + CHAR_W - HEAD_INSET - l) - 0.02;
      const slideRight = r - (p.x + HEAD_INSET) + 0.02;
      const nudge = -slideLeft <= slideRight ? slideLeft : slideRight;
      const nx = p.x + nudge;
      if (Math.abs(nudge) <= CORNER_NUDGE && nx >= 1 && nx <= 100 - CHAR_W - 1 && !plats.some((o) => isSolidBlock(o) && hitsCeiling(nx, p.y, prevY, p.vy, o))) {
        p.x = nx;
        nudged = Math.sign(nudge);
        continue;
      }
      bumpSpeed = p.vy;
      bumpBlock = i;
      p.y = bot - CHAR_H;
      p.vy = 0;
      bumpedHead = true;
      p.bumped = 0;
    }
  }

  // 4b. Land on the top edge of any platform when falling (lifts, blinking and crumbling ones stay one-way)
  const wasGrounded = p.isGrounded;
  const fallSpeed = -p.vy;
  p.isGrounded = false;
  p.riding = -1;
  let standingOn: PlatformDef | null = null;
  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (!platformSolid(plat, i, t, crumble)) continue;
    const pos = platPos(plat, t);
    const prevPos = plat.move ? platPos(plat, tPrev) : pos;
    const rise = Math.max(0, pos.y - prevPos.y); // a lift moving up must still catch us
    const inside = p.x + CHAR_W > pos.x + 0.5 && p.x < pos.x + plat.w - 0.5;
    if (inside && prevY >= prevPos.y - 0.6 - rise && p.y <= pos.y && p.vy <= 0) {
      p.y = pos.y;
      p.vy = 0;
      p.isGrounded = true;
      p.riding = i;
      standingOn = plat;
      break;
    }
  }

  if (p.y < GROUND_Y) {
    p.y = GROUND_Y;
    p.vy = 0;
    p.isGrounded = true;
  }
  p.landed += dt;
  if (p.isGrounded && !wasGrounded && fallSpeed > 0.45) {
    p.landed = 0;
    p.landPow = Math.min(1, (fallSpeed - 0.45) / 1.2);
  }
  if (p.y > 92) {
    p.y = 92;
    p.vy = Math.min(p.vy, 0);
  }

  // 5. Special surfaces
  p.bounced += dt;
  if (!bumpedHead) p.bumped += dt;
  if (standingOn?.kind === "bounce") {
    p.vy = standingOn.power ?? 1.25;
    p.isGrounded = false;
    p.riding = -1;
    p.bounced = 0;
    p.jumpHeld = false; // a bounce-pad launch is never cut short
    standingOn = null;
  }
  if (standingOn?.kind === "crumble") {
    const st = crumble.get(p.riding) ?? { stood: 0, brokenUntil: 0 };
    st.stood += dt / 60;
    if (st.stood >= CRUMBLE_AFTER) {
      st.stood = 0;
      st.brokenUntil = t + CRUMBLE_RESPAWN;
    }
    crumble.set(p.riding, st);
  }
  // cracks heal slowly when nobody stands on them
  for (const [i, st] of crumble) {
    if (i !== p.riding && st.stood > 0) st.stood = Math.max(0, st.stood - dt / 240);
  }
  p.surface = standingOn;

  // a few frames of grace after walking off an edge
  p.coyote = p.isGrounded ? 5 : Math.max(0, p.coyote - dt);

  // 6. Hazards: spikes, acid, saws, icicles
  let hitHazard = false;
  for (const h of map.hazards) {
    const pos = hazardPos(h, t);
    const hh = h.h ?? DEFAULT_HAZARD_H[h.kind ?? "spikes"];
    // only from the hazard's own floor: a head poking up through the floor above does not count
    const onItsFloor = p.y >= hazardFloor(map, h) - 1;
    if (onItsFloor && p.x + CHAR_W > pos.x + 1 && p.x < pos.x + h.w - 1 && p.y < pos.y + hh - 1 && p.y + CHAR_H > pos.y + 0.5) {
      hitHazard = true;
      break;
    }
  }

  // Safe spot to come back to: a steady static platform away from every hazard's path
  if (!hitHazard && p.isGrounded && standingOn && isSafeGround(standingOn)) {
    const nearDanger = map.hazards.some((h) => {
      const reach = h.move?.axis === "x" ? h.move.range : 0;
      const hy = h.y;
      const top = hy + (h.h ?? DEFAULT_HAZARD_H[h.kind ?? "spikes"]) + (h.move?.axis === "y" ? h.move.range : 0);
      // on its level, or hanging / dropping over this floor (icicles): never respawn under it
      const sameLevel = (p.y >= hy - 1 && p.y <= top + 1) || Math.abs(hazardFloor(map, h) - p.y) < 1;
      return sameLevel && p.x + CHAR_W > h.x - 5 && p.x < h.x + h.w + reach + 5;
    });
    if (!nearDanger) {
      p.respawnX = p.x;
      p.respawnY = p.y;
    }
  }

  // 7. Proximity prompt for the next locked door
  let nearDoor: number | null = null;
  for (const cp of map.doors) {
    if (!unlocked.includes(cp.num)) {
      const dx = Math.abs(p.x + CHAR_W / 2 - (cp.x + DOOR_W / 2));
      // feet on the door's floor (not jumping up from the floor below)
      if (dx < 10 && p.y >= cp.y - 0.5 && p.y < cp.y + 6) {
        nearDoor = cp.num;
        break;
      }
    }
  }

  const ex = map.exit;
  const atExit =
    unlocked.length >= DOORS && p.x + CHAR_W >= ex.x && p.x <= ex.x + ex.w && p.y >= ex.y - 0.5 && p.y <= ex.y + ex.h;

  return { hitHazard, bumpedHead, bumpSpeed, bumpBlock, nudged, nearDoor, atExit };
}

const EPS = 0.01;

/** Moving up, the head (narrowed by HEAD_INSET) crossed the underside of a solid block this frame. */
function hitsCeiling(x: number, y: number, prevY: number, vy: number, plat: PlatformDef): boolean {
  const bot = blockBottom(plat);
  return (
    vy > 0 &&
    x + CHAR_W - HEAD_INSET > plat.x &&
    x + HEAD_INSET < plat.x + plat.w &&
    prevY + CHAR_H <= bot + 0.6 &&
    y + CHAR_H > bot
  );
}

/** Fixed, always-there platforms are solid blocks; lifts, blinking and crumbling ones are one-way. */
export function isSolidBlock(p: PlatformDef): boolean {
  return !p.move && p.kind !== "blink" && p.kind !== "crumble";
}

/** Bottom of a solid block: ground blocks and low pillars (over acid) reach the floor. */
export function blockBottom(p: PlatformDef): number {
  if (p.y <= GROUND_Y + 0.5 || (!p.move && p.y <= 10.5)) return 0;
  return p.y - PLATFORM_H - PLATFORM_DEPTH;
}

/** The floor a hazard stands on (or hangs above): the highest static platform under its lowest point. */
const hazardFloors = new WeakMap<object, number>();
function hazardFloor(map: MapDef, h: MapDef["hazards"][number]): number {
  const cached = hazardFloors.get(h);
  if (cached !== undefined) return cached;
  const reach = h.move?.axis === "x" ? h.move.range : 0;
  let floor = GROUND_Y;
  for (const pl of map.platforms) {
    if (pl.move) continue;
    const overlaps = pl.x < h.x + h.w + reach && pl.x + pl.w > h.x;
    if (overlaps && pl.y <= h.y + 0.01 && pl.y > floor) floor = pl.y;
  }
  hazardFloors.set(h, floor);
  return floor;
}

function isSafeGround(p: PlatformDef): boolean {
  if (p.move || p.w < 10) return false;
  const k = p.kind ?? "solid";
  return k === "solid" || k === "ice";
}

export function respawn(p: PlayerState) {
  p.x = p.respawnX;
  p.y = p.respawnY;
  p.vx = 0;
  p.vy = 0;
  p.riding = -1;
  p.isGrounded = false;
  p.jumpHeld = false;
  p.jumpBuf = 0;
  p.frozen = RESPAWN_FREEZE;
}

export const floorOf = (map: MapDef, y: number) => map.floors.filter((f) => f <= y + 0.5).length || 1;
