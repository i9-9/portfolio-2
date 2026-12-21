"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useReducedMotion } from "framer-motion";
import { isFigmaCapture } from "@/lib/figma-capture";

declare global {
  interface Window {
    __splashSeen?: boolean;
  }
}

/**
 * The splash plays on every page load. The flag lives on `window`, so it only
 * survives client-side navigation (coming back to the landing from /work/*).
 */
export function isSplashSeen(): boolean {
  return typeof window !== "undefined" && window.__splashSeen === true;
}

export function markSplashSeen() {
  window.__splashSeen = true;
}

/** Hard cap so a stuck canvas never blocks the landing forever. */
export const SPLASH_MAX_MS = 5000;
/** Minimum dwell: the trama is meant to be seen, even when everything is already loaded. */
export const SPLASH_MIN_MS = 3000;
/** Cap waiting on document.fonts.ready. */
export const SPLASH_FONT_CAP_MS = 1400;

type SplashHandoffContextValue = {
  handoff: boolean;
  notifyHandoff: () => void;
  /** Hero canvas / graphic collage (or static fallback) is usable. */
  heroVisualReady: boolean;
  notifyHeroVisualReady: () => void;
};

const SplashHandoffContext = createContext<SplashHandoffContextValue>({
  handoff: false,
  notifyHandoff: () => {},
  heroVisualReady: false,
  notifyHeroVisualReady: () => {},
});

export function SplashHandoffProvider({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [handoff, setHandoff] = useState(false);
  const [heroVisualReady, setHeroVisualReady] = useState(false);
  const heroReadyOnce = useRef(false);

  useLayoutEffect(() => {
    if (reduced === null) return;
    if (reduced || isFigmaCapture() || isSplashSeen()) setHandoff(true);
  }, [reduced]);

  const notifyHandoff = useCallback(() => setHandoff(true), []);

  const notifyHeroVisualReady = useCallback(() => {
    if (heroReadyOnce.current) return;
    heroReadyOnce.current = true;
    setHeroVisualReady(true);
  }, []);

  return (
    <SplashHandoffContext.Provider
      value={{
        handoff,
        notifyHandoff,
        heroVisualReady,
        notifyHeroVisualReady,
      }}
    >
      {children}
    </SplashHandoffContext.Provider>
  );
}

export function useSplashHandoff() {
  return useContext(SplashHandoffContext);
}
