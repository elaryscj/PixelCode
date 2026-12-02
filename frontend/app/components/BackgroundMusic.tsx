import { useRef, useEffect } from "react";
import { useLocation } from "react-router";
import { useAudio } from "../context/AudioContex";

// Lo-fi tracks from Open Lo-Fi (CC0, public domain) - see public/soundtracks/CREDITS.txt.
// Each list plays its tracks one after another and starts over at the end.
const MENU_TRACKS = [
  "/soundtracks/lofi-2-am-debug-loop.m4a",
  "/soundtracks/lofi-cursor-after-midnight.m4a",
];
const PLAY_TRACKS = [
  "/soundtracks/lofi-pixel-quest-save-point.m4a",
  "/soundtracks/lofi-rain-off-the-neon-signs.m4a",
];

export function BackgroundMusic() {
  const menuRef = useRef<HTMLAudioElement>(null);
  const playRef = useRef<HTMLAudioElement>(null);
  const menuIndex = useRef(0);
  const playIndex = useRef(0);
  const { volume } = useAudio();
  const { pathname } = useLocation();
  const isPlayPage = /^\/play(?:\/|$)/i.test(pathname);

  // Keep both players at the current volume whenever it changes; the race music (lib/tension.ts)
  // ducks the lo-fi track while it swells.
  useEffect(() => {
    if (menuRef.current) menuRef.current.volume = volume;
    if (playRef.current) playRef.current.volume = volume;
    const duck = (e: Event) => {
      const level = Number((e as CustomEvent).detail) || 0;
      if (playRef.current) playRef.current.volume = volume * (1 - 0.65 * level);
    };
    window.addEventListener("pc-tension", duck);
    return () => window.removeEventListener("pc-tension", duck);
  }, [volume]);

  // Swap which playlist plays based on the route.
  useEffect(() => {
    const active = isPlayPage ? playRef.current : menuRef.current;
    const inactive = isPlayPage ? menuRef.current : playRef.current;

    inactive?.pause();
    if (!active) return;

    const start = () => {
      void active.play().catch(() => {
        // Retry on user interaction if autoplay is blocked.
      });
    };

    start();
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);

    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      active.pause();
    };
  }, [isPlayPage]);

  // When a track ends, load the next one of the same list and keep playing.
  const next = (el: HTMLAudioElement | null, tracks: string[], index: { current: number }) => {
    if (!el) return;
    index.current = (index.current + 1) % tracks.length;
    el.src = tracks[index.current];
    void el.play().catch(() => {});
  };

  return (
    <>
      <audio
        ref={menuRef}
        src={MENU_TRACKS[0]}
        preload="metadata"
        onEnded={() => next(menuRef.current, MENU_TRACKS, menuIndex)}
      />
      <audio
        ref={playRef}
        src={PLAY_TRACKS[0]}
        preload="none"
        onEnded={() => next(playRef.current, PLAY_TRACKS, playIndex)}
      />
    </>
  );
}
