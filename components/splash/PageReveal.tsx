"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  SPLASH_FONT_CAP_MS,
  SPLASH_MAX_MS,
  SPLASH_MIN_MS,
  isSplashSeen,
  markSplashSeen,
  useSplashHandoff,
} from "@/lib/splash/SplashHandoffContext";
import { EASE_CINEMATIC } from "@/lib/motion/easing";
import { TramaLoader } from "@/components/splash/TramaLoader";

const SPLASH_EXIT_MS = 950;

/** Real loader: trama UI until fonts + hero visual are ready (min dwell, hard cap). */
export function PageReveal() {
  const reduced = useReducedMotion();
  const { notifyHandoff, heroVisualReady } = useSplashHandoff();
  const handoffRef = useRef(notifyHandoff);
  handoffRef.current = notifyHandoff;

  const [done, setDone] = useState(isSplashSeen);
  const [minDone, setMinDone] = useState(false);
  const [fontsDone, setFontsDone] = useState(false);
  const [capped, setCapped] = useState(false);
  const finishedRef = useRef(false);

  // Skip splash before first paint when reduced motion or already seen on this page load.
  useLayoutEffect(() => {
    if (reduced === null) return;
    if (!reduced && !isSplashSeen()) return;
    handoffRef.current?.();
    setDone(true);
  }, [reduced]);

  useEffect(() => {
    if (reduced !== false || isSplashSeen()) return;

    const fontsP =
      typeof document !== "undefined" && document.fonts?.ready
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve(undefined);

    const minTimer = setTimeout(() => setMinDone(true), SPLASH_MIN_MS);
    const maxTimer = setTimeout(() => setCapped(true), SPLASH_MAX_MS);
    const fontCap = new Promise<void>((r) => {
      setTimeout(r, SPLASH_FONT_CAP_MS);
    });

    void Promise.race([fontsP, fontCap]).finally(() => setFontsDone(true));

    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
    };
  }, [reduced]);

  useEffect(() => {
    if (done || finishedRef.current) return;
    if (reduced !== false) return;

    const ready =
      capped || (minDone && fontsDone && heroVisualReady);
    if (!ready) return;

    finishedRef.current = true;
    markSplashSeen();
    handoffRef.current?.();
    setDone(true);
  }, [done, reduced, minDone, fontsDone, heroVisualReady, capped]);

  // Keep the page from scrolling unseen under the overlay (capture: runs before Lenis).
  useEffect(() => {
    if (done) return;
    const block = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const options = { capture: true, passive: false };
    window.addEventListener("wheel", block, options);
    window.addEventListener("touchmove", block, options);
    return () => {
      window.removeEventListener("wheel", block, options);
      window.removeEventListener("touchmove", block, options);
    };
  }, [done]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          className="fixed inset-0 z-[10000] min-h-dvh bg-background select-none"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: SPLASH_EXIT_MS / 1000, ease: EASE_CINEMATIC }}
          role="status"
          aria-label="Loading"
        >
          <TramaLoader />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
