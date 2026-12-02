// app/routes/practice.tsx
// Solo practice: run any arena map offline. Doors open instantly with E (no challenge, no rating).
import { raceTension, useTension } from "~/lib/tension";
import { before, doorHitStop, feel, newFeel, spriteTransform, stage, teleportBack } from "~/game/feel";
import { useEffect, useRef, useState } from "react";
import { ClientOnly } from "~/lib/currentUser";
import ScreenLoading from "~/components/ScreenLoading";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { FitBox } from "~/components/game/FitBox";
import { MapLayer, animateMap } from "~/components/game/MapLayer";
import { AnimatedSkin, type SkinHandle } from "~/components/skins";
import { getCurrentUser } from "~/api/auth";
import { MAPS, getMap, worldTime } from "~/game/maps";
import TouchControls from "~/components/game/TouchControls";
import { burst, doorOpenFx, flash, shake } from "~/components/game/fx";
import { sfx } from "~/lib/sfx";
import ChallengeModal from "~/components/game/ChallengeModal";
import { checkPractice, getPracticeChallenge, type PracticeChallenge } from "~/api/stats";
import { CHAR_H, CHAR_W, DOORS, createPlayer, doorRespawn, stepPlayer, type CrumbleState } from "~/game/physics";

export function meta() {
  return [{ title: "Practice | PixelCode Arena" }];
}

/** practice levels: every door of that level, or a mix that grows like in a match */
const LEVELS = ["EASY", "MEDIUM", "HARD", "MIX"] as const;
type Level = (typeof LEVELS)[number];
const MIX = ["EASY", "EASY", "MEDIUM", "HARD"];
const isLevel = (v: string | null): v is Level => !!v && (LEVELS as readonly string[]).includes(v);

function PracticeScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const mapId = Math.min(MAPS.length - 1, Math.max(0, Number(params.get("map") ?? 0) || 0));
  const map = getMap(mapId);
  const me = getCurrentUser();
  const skin = me?.activeSkin ?? "neon_ronin";
  // ?tasks=EASY|MEDIUM|HARD|MIX: doors ask for real code (checked on the server); none = doors open with E
  const rawTasks = params.get("tasks");
  const tasks: Level | null = me && isLevel(rawTasks) ? rawTasks : null;
  const [challenge, setChallenge] = useState<PracticeChallenge | null>(null);
  const [taskMsg, setTaskMsg] = useState<string | null>(null);
  const [solvedTasks, setSolvedTasks] = useState(0);
  const challengeRef = useRef<PracticeChallenge | null>(null);
  challengeRef.current = challenge;
  /** the challenge of each door in this run (reopening a door shows the same one) */
  const doorTasks = useRef<Record<number, PracticeChallenge>>({});
  const loadingTask = useRef(false);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const [unlocked, setUnlocked] = useState<number[]>([]);
  const [near, setNear] = useState<number | null>(null);
  // key hints sit on the arena until the player starts moving
  const [hints, setHints] = useState(true);
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState<number | null>(null);
  useTension(raceTension(unlocked.length, null, DOORS, finished !== null));
  const [deaths, setDeaths] = useState(0);

  const feelRef = useRef(newFeel());

  // First visit: a short guided start (move -> jump -> open a door -> climb a floor), then never again.
  const [tut, setTut] = useState<TutStep | null>(null);
  const tutRef = useRef<TutStep | null>(null);
  tutRef.current = tut;
  useEffect(() => {
    if (localStorage.getItem(TUT_KEY) !== "done") setTut("move");
  }, []);
  const finishTut = () => {
    localStorage.setItem(TUT_KEY, "done");
    setTut(null);
  };

  const player = useRef(createPlayer(map));
  const crumble = useRef<CrumbleState>(new Map());
  const unlockedRef = useRef<number[]>([]);
  const nearRef = useRef<number | null>(null);
  const keys = useRef<Record<string, boolean>>({});
  const startedAt = useRef(performance.now());
  const doneRef = useRef(false);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const playerDom = useRef<HTMLDivElement | null>(null);
  const spriteDom = useRef<HTMLDivElement | null>(null);
  const skinRef = useRef<SkinHandle | null>(null);
  unlockedRef.current = unlocked;
  nearRef.current = near;

  const reset = () => {
    player.current = createPlayer(map);
    crumble.current = new Map();
    setUnlocked([]);
    setNear(null);
    setFinished(null);
    setDeaths(0);
    setChallenge(null);
    setSolvedTasks(0);
    setTaskMsg(null);
    doorTasks.current = {};
    doneRef.current = false;
    startedAt.current = performance.now();
  };
  useEffect(reset, [mapId, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  const unlockDoor = (num: number) => {
    setUnlocked((u) => (u.includes(num) ? u : [...u, num]));
    const d = map.doors.find((x) => x.num === num);
    sfx.doorOpen();
    flash(arenaRef.current);
    doorHitStop(arenaRef.current, player.current);
    if (d) {
      doorOpenFx(arenaRef.current, d.x + 3.25, d.y);
      burst(arenaRef.current, d.x + 3, d.y + 6, { count: 12, spread: 70 });
      sfx.doorHiss();
      const r = doorRespawn(d);
      player.current.respawnX = r.x;
      player.current.respawnY = r.y;
    }
  };
  const unlockRef = useRef(unlockDoor);
  unlockRef.current = unlockDoor;

  const openTask = async (num: number) => {
    const level = tasksRef.current;
    if (!level || loadingTask.current) return;
    for (const k of Object.keys(keys.current)) keys.current[k] = false; // stop running while the editor is open
    const cached = doorTasks.current[num];
    if (cached) {
      setChallenge(cached);
      return;
    }
    loadingTask.current = true;
    setTaskMsg(t("p_task_loading"));
    try {
      const used = Object.values(doorTasks.current).map((c) => c.challengeId);
      const c = await getPracticeChallenge(level === "MIX" ? MIX[num - 1] : level, num, used);
      doorTasks.current[num] = c;
      setChallenge(c);
      setTaskMsg(null);
    } catch (e) {
      setTaskMsg(e instanceof Error ? e.message : t("cm_unavailable"));
    } finally {
      loadingTask.current = false;
    }
  };
  const openTaskRef = useRef(openTask);
  openTaskRef.current = openTask;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (challengeRef.current) return; // typing code: no running, jumping or menu
      keys.current[e.code] = true;
      if ((e.code === "KeyE" || e.code === "Enter") && nearRef.current) {
        const num = nearRef.current;
        const prev = num === 1 || unlockedRef.current.includes(num - 1);
        if (prev && !unlockedRef.current.includes(num)) {
          if (tasksRef.current) void openTaskRef.current(num);
          else unlockRef.current(num);
        }
      }
      setHints(false);
      if (e.code === "KeyR") teleportBack(arenaRef.current, spriteDom.current, player.current, false);
      if (e.code === "Escape") navigate("/");
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
      // buttons fire on Space keyup: never let a jump switch the map
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [map]);

  useEffect(() => {
    let id: number;
    let last = performance.now();
    let tPrev = worldTime();
    let frame = 0;
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(2.5, Math.max(0.2, (now - last) / 16.667));
      last = now;
      const t = worldTime();
      const p = player.current;
      const k = keys.current;
      if (!doneRef.current) {
        const b = before(p);
        const res = stepPlayer(
          p,
          {
            left: !!(k["KeyA"] || k["ArrowLeft"]),
            right: !!(k["KeyD"] || k["ArrowRight"]),
            jump: !!(k["Space"] || k["KeyW"] || k["ArrowUp"]),
          },
          map,
          unlockedRef.current,
          crumble.current,
          t,
          tPrev,
          dt,
        );
        feel(arenaRef.current, p, b, res, feelRef.current, dt);
        const step = tutRef.current;
        if (step) {
          const next = nextTutStep(step, p, b, map, unlockedRef.current, res.nearDoor);
          if (next !== step) {
            if (next === "done") {
              localStorage.setItem(TUT_KEY, "done");
              setTut(null);
            } else setTut(next);
          }
        }
        if (res.hitHazard) {
          shake(arenaRef.current, 10);
          sfx.hazard();
          teleportBack(arenaRef.current, spriteDom.current, p);
          setDeaths((d) => d + 1);
        }
        if (res.nearDoor !== nearRef.current) setNear(res.nearDoor);
        if (res.atExit) {
          doneRef.current = true;
          setFinished((now - startedAt.current) / 1000);
          sfx.victory();
        }
        if (++frame % 15 === 0) setElapsed((now - startedAt.current) / 1000);
      }
      animateMap(arenaRef.current, map, t, false, crumble.current);
      stage(arenaRef.current, p);
      if (playerDom.current) {
        playerDom.current.style.left = `${p.x}%`;
        playerDom.current.style.bottom = `${p.y}%`;
      }
      if (spriteDom.current) {
        spriteDom.current.style.transform = spriteTransform(p);
      }
      skinRef.current?.setAnim(!p.isGrounded ? (p.vy > 0 ? "jump" : "fall") : Math.abs(p.vx) > 0.08 ? "walk" : "idle");
      tPrev = t;
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [map]);

  return (
    <div dir="ltr" className="h-dvh overflow-hidden bg-[#050814] flex flex-col p-2 sm:p-3 short:p-1.5 font-pixel select-none">
      <TouchControls
        keys={keys.current}
        canInteract={near !== null}
        onInteract={() => {
          window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
          window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
        }}
        onRespawn={() => {
          window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR" }));
          window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyR" }));
        }}
      />
      <div className="hidden pointer-coarse:portrait:flex fixed inset-0 z-[55] flex-col items-center justify-center gap-6 bg-[#050814]/95 text-center px-8">
        <div className="text-7xl text-neon animate-bounce">⟳</div>
        <p className="text-yellow text-2xl">{t("rotate_title")}</p>
        <p className="font-sans text-gray-400 text-sm">{t("rotate_text")}</p>
      </div>
      <header className="flex flex-wrap short:flex-nowrap justify-between items-center gap-3 mb-2 short:mb-1 shrink-0">
        <div className="flex items-center gap-3 shrink-0">
          {/* clear way back: this used to be only the logo, which also led to /play instead of the menu */}
          <Link
            to="/"
            className="border-2 border-pink text-pink px-3 py-1.5 text-xs short:text-[10px] short:py-1 hover:bg-pink/10 relative z-50"
          >
            &lt; {t("menu")}
          </Link>
          <div className="text-yellow text-xl short:text-sm leading-none">
            PIXELCODE<br />
            <span className="text-pink text-xs">{t("menu_practice")}</span>
          </div>
        </div>
        <div className="flex flex-wrap short:flex-nowrap short:overflow-x-auto scrollbar-none gap-2 min-w-0">
          {MAPS.map((m) => (
            <button
              key={m.id}
              onClick={(e) => {
                e.currentTarget.blur();
                setParams({ map: String(m.id) });
              }}
              className={`shrink-0 text-[10px] px-2 py-1 border ${m.id === mapId ? "border-yellow text-yellow bg-yellow/10" : "border-neon/40 text-neon/70 hover:border-neon hover:text-neon"}`}
            >
              {m.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap short:flex-nowrap gap-2 items-center min-w-0">
          <span className="text-[10px] text-gray-400">{t("p_doors_mode")}</span>
          <button
            onClick={(e) => {
              e.currentTarget.blur();
              setParams({ map: String(mapId) });
            }}
            className={`shrink-0 text-[10px] px-2 py-1 border ${!tasks ? "border-yellow text-yellow bg-yellow/10" : "border-pink/40 text-pink/70 hover:border-pink hover:text-pink"}`}
          >
            {t("p_mode_free")}
          </button>
          {me ? (
            LEVELS.map((l) => (
              <button
                key={l}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setParams({ map: String(mapId), tasks: l });
                }}
                className={`shrink-0 text-[10px] px-2 py-1 border ${tasks === l ? "border-yellow text-yellow bg-yellow/10" : "border-pink/40 text-pink/70 hover:border-pink hover:text-pink"}`}
              >
                {l === "MIX" ? t("p_level_mix") : l}
              </button>
            ))
          ) : (
            <Link to="/login" className="text-[10px] text-pink underline">{t("p_tasks_login")}</Link>
          )}
        </div>
      </header>

      <FitBox aspect={1}>
        {({ width, height }) => (
      <div
        className="relative bg-[#081026] overflow-hidden ring-1 ring-white/10 shadow-[0_0_40px_rgba(0,0,0,0.8)]"
        style={{ width, height }}
        title={map.tagline}
      >
        {/* stats on the arena itself, top-left */}
        <div className="absolute top-2 left-3 z-30 flex gap-4 text-[10px] text-neon/90 pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          <span className="text-yellow">{map.name}</span>
          <span>{t("p_doors")} {unlocked.length}/{DOORS}</span>
          <span>{t("p_falls")} {deaths}</span>
          {tasks && <span className="text-pink">{t("p_tasks_solved", { n: solvedTasks })}</span>}
          <span className="text-white">{(finished ?? elapsed).toFixed(1)}s</span>
        </div>
              <div className={`absolute top-9 left-1/2 -translate-x-1/2 z-30 flex flex-wrap justify-center gap-4 px-3 py-2 bg-black/70 text-[10px] text-gray-300 uppercase pointer-events-none pointer-coarse:hidden transition-opacity duration-700 ${hints && !tut ? "opacity-100" : "opacity-0"}`}>
          <span><kbd className="border border-gray-600 px-2 py-0.5 text-white">A / D</kbd> {t("k_move")}</span>
          <span><kbd className="border border-gray-600 px-2 py-0.5 text-white">SPACE</kbd> {t("k_jump")}</span>
          <span><kbd className="border border-neon text-neon px-2 py-0.5">E</kbd> {t(tasks ? "p_open_door_task" : "p_open_door")}</span>
          <span><kbd className="border border-gray-600 px-2 py-0.5 text-white">R</kbd> {t("k_respawn")}</span>
          <span><kbd className="border border-gray-600 px-2 py-0.5 text-white">ESC</kbd> {t("menu")}</span>
        </div>
        {tut && (
          <div className="absolute top-9 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 bg-black/80 ring-1 ring-yellow/60 text-yellow text-[clamp(10px,1.1vw,14px)] uppercase shadow-[0_0_20px_rgba(253,224,71,0.25)] enter-up" key={tut}>
            <span className="animate-pulse">▶</span>
            <span>{t(`tut_${tut}${touch && tut !== "up" ? "_touch" : ""}`)}</span>
            <button type="button" onClick={finishTut} className="ml-2 text-[9px] text-gray-400 hover:text-white normal-case">
              {t("tut_skip")}
            </button>
          </div>
        )}
        <div ref={arenaRef} className="absolute inset-0">
          <MapLayer map={map} mirror={false} unlocked={unlocked} doors={{}} tone="neon" nearCheckpoint={near} />
          <div
            ref={playerDom}
            className="absolute z-20 pointer-events-none"
            style={{ left: `${map.start.x}%`, bottom: `${map.start.y}%`, width: `${CHAR_W}%`, height: `${CHAR_H}%` }}
          >
            <div ref={spriteDom} className="relative w-full h-full origin-bottom">
              <AnimatedSkin ref={skinRef} id={skin} className="w-full h-full" fillBox />
            </div>
          </div>
        </div>

        {finished !== null && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/75">
            <div className="text-yellow text-3xl">{t("p_cleared")}</div>
            <div className="text-white">{finished.toFixed(1)}s · {deaths} {t("p_falls_lower")}</div>
            {tasks && <div className="text-pink text-xs">{t("p_tasks_solved", { n: solvedTasks })}</div>}
            <div className="flex gap-3">
              <button onClick={reset} className="border-2 border-neon text-neon px-4 py-2 text-xs hover:bg-neon/10">
                {t("p_run_again")}
              </button>
              <Link to="/" className="border-2 border-pink text-pink px-4 py-2 text-xs hover:bg-pink/10">
                {t("menu")}
              </Link>
            </div>
          </div>
        )}
      </div>
        )}
      </FitBox>

      {taskMsg && <p className="text-center text-pink text-[10px] mt-1 shrink-0">{taskMsg}</p>}
      {challenge && (
        <ChallengeModal
          roomCode=""
          challenge={challenge}
          isOpen
          serverUnlocked={unlocked.includes(challenge.cpNum)}
          onClose={() => setChallenge(null)}
          onSuccess={(cp) => {
            if (!unlockedRef.current.includes(cp)) {
              unlockRef.current(cp);
              setSolvedTasks((n) => n + 1);
            }
            setChallenge(null);
          }}
          submit={(_cp, src) => checkPractice(challenge.challengeId, src)}
          hideTimer
        />
      )}


    </div>
  );
}


// ------------------------------------------------------------------ first-visit tutorial

const TUT_KEY = "pixelcode.tutorial";
type TutStep = "move" | "jump" | "door" | "up";

/** Advances the guided start from what the player just did. "done" ends it. */
function nextTutStep(
  step: TutStep,
  p: { x: number; y: number; isGrounded: boolean; vy: number },
  b: { grounded: boolean },
  map: { start: { x: number }; floors: number[] },
  unlocked: number[],
  nearDoor: number | null,
): TutStep | "done" {
  if (step === "move") return Math.abs(p.x - map.start.x) > 8 ? "jump" : step;
  if (step === "jump") return b.grounded && !p.isGrounded && p.vy > 0.5 ? (unlocked.includes(1) ? "up" : "door") : step;
  if (step === "door") return unlocked.includes(1) ? "up" : step;
  // "up": reach the second floor
  return p.isGrounded && p.y >= (map.floors[1] ?? 99) - 0.5 ? "done" : step;
}
export default function Practice() {
  return <ClientOnly fallback={<ScreenLoading />}>{() => <PracticeScreen />}</ClientOnly>;
}
