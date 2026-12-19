"use client";

import {
  useEffect, useState, useRef, useCallback, useMemo, useLayoutEffect,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

const MAX_FILES = 18;
/** Pixels of movement before a pointer gesture counts as drag (click opens block view). */
const DRAG_THRESHOLD_PX = 10;

function hashSeed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function seededUnit(seed: number, i: number): number {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

type LayoutItem = {
  name: string;
  leftPct: number;
  topPct: number;
  rot: number;
  baseZ: number;
  width: number;
};

type Interaction = {
  name: string;
  startX: number;
  startY: number;
  isDrag: boolean;
};

type OriginRect = { left: number; top: number; width: number; height: number };

function displayName(filename: string): string {
  return filename.replace(/\.[^.]+$/, "");
}

/** Card preview — pre-generated via `npm run thumbs:dg` (440px JPEG). */
function dgThumbSrc(filename: string): string {
  return `/dg/thumbs/${encodeURIComponent(displayName(filename))}.jpg`;
}

/** Lightbox asset — pre-resized (long edge ≤1800px) via `npm run thumbs:dg`. */
function dgViewSrc(filename: string): string {
  return `/dg/view/${encodeURIComponent(filename)}`;
}

function dgFullSrc(filename: string): string {
  return `/dg/${encodeURIComponent(filename)}`;
}

export function GraphicDesktopHero({
  className,
  onReady,
}: {
  className?: string;
  onReady?: () => void;
}) {
  const [images, setImages] = useState<string[]>([]);
  /**
   * Card drag state lives in refs and is written straight to the DOM
   * (transform / z-index): dragging never re-renders React, so it follows the
   * pointer at the display's frame rate.
   */
  const offsetRef = useRef<Record<string, { dx: number; dy: number }>>({});
  const zRef = useRef<Record<string, number>>({});
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragRaf = useRef(0);
  const [openFile, setOpenFile] = useState<string | null>(null);
  /** The previously viewed asset — shown small to the left of the current one. */
  const [prevFile, setPrevFile] = useState<string | null>(null);
  const prevFileRef = useRef<string | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const zCounter = useRef(200);
  const dragging = useRef<string | null>(null);
  const lastPtr = useRef({ x: 0, y: 0 });
  const interaction = useRef<Interaction | null>(null);
  /** +/-1 for image crossfade slide direction after keyboard or button navigation */
  const navDirRef = useRef(1);

  /** Swipe feedback written straight to the DOM — no React render per pointermove. */
  const applySwipe = useCallback((x: number, y: number, animated: boolean) => {
    swipeXRef.current = x;
    swipeYRef.current = y;
    const layer = swipeLayerRef.current;
    const shell = swipeShellRef.current;
    if (layer) {
      layer.style.transition = animated
        ? "transform 0.45s cubic-bezier(0.32, 0.72, 0, 1)"
        : "none";
      layer.style.transform = x || y ? `translate3d(${x}px, ${y}px, 0)` : "";
    }
    if (shell) {
      shell.style.transition = animated
        ? "opacity 0.3s cubic-bezier(0.32, 0.72, 0, 1)"
        : "none";
      shell.style.opacity =
        y > 0 ? String(Math.max(0.4, 1 - y / (window.innerHeight * 0.6))) : "1";
    }
  }, []);

  /**
   * Manual FLIP (First-Last-Invert-Play) for the "open" transition: the
   * clicked card never moves — instead the fullscreen image is momentarily
   * transformed to exactly match the card's on-screen rect, then released
   * back to its natural layout with a CSS transition, so it visually grows
   * out of the card it was opened from. Navigation (arrows/swipe) keeps the
   * plain cross-fade below and doesn't use this.
   */
  const thumbImgRefs = useRef<Record<string, HTMLImageElement | null>>({});
  const mainImgRef = useRef<HTMLImageElement | null>(null);
  const openOriginRect = useRef<OriginRect | null>(null);
  const openTrigger = useRef<"click" | "nav">("click");

  /** Viewer swipe state */
  const swipeLayerRef = useRef<HTMLDivElement | null>(null);
  const swipeShellRef = useRef<HTMLDivElement | null>(null);
  const swipeXRef = useRef(0);
  const swipeYRef = useRef(0);
  const viewerSwipeStart = useRef<{ x: number; y: number; time: number } | null>(null);
  const viewerSwiping = useRef(false);
  const viewerSwipeDirection = useRef<"horizontal" | "vertical" | null>(null);

  useEffect(() => setPortalReady(true), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/graphics-images")
      .then((r) => r.json())
      .then((d: { images?: string[] }) => {
        if (cancelled) return;
        if (d.images?.length) setImages(d.images.slice(0, MAX_FILES));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) onReadyRef.current?.();
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Warm the lightbox assets once the desktop is idle (3 MB total after the
   * resize), and decode them off the main thread, so opening a card or
   * stepping with the arrows never waits on the network or a big decode.
   */
  useEffect(() => {
    if (!images.length) return;
    let cancelled = false;
    const keep: HTMLImageElement[] = [];
    const warm = () => {
      images.forEach((name, i) => {
        window.setTimeout(() => {
          if (cancelled) return;
          const img = new Image();
          img.decoding = "async";
          img.src = dgViewSrc(name);
          void img.decode?.().catch(() => {});
          keep.push(img);
        }, i * 120);
      });
    };
    const ric = window.requestIdleCallback?.bind(window);
    const id = ric ? ric(warm, { timeout: 2500 }) : window.setTimeout(warm, 800);
    return () => {
      cancelled = true;
      if (ric) window.cancelIdleCallback?.(id);
      else window.clearTimeout(id);
    };
  }, [images]);

  const goAdjacent = useCallback((delta: number) => {
    openTrigger.current = "nav";
    setOpenFile((cur) => {
      if (!cur || images.length < 2) return cur;
      const i = images.indexOf(cur);
      if (i < 0) return cur;
      const n = images.length;
      navDirRef.current = delta >= 0 ? 1 : -1;
      return images[(i + delta + n) % n];
    });
  }, [images]);

  useEffect(() => {
    if (openFile) setPrevFile(prevFileRef.current);
    prevFileRef.current = openFile;
  }, [openFile]);

  useEffect(() => {
    if (!openFile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    
    // Reset swipe state when image changes
    applySwipe(0, 0, false);
    viewerSwipeStart.current = null;
    viewerSwiping.current = false;
    viewerSwipeDirection.current = null;
    
    const onKey = (e: KeyboardEvent) => {
      const ae = document.activeElement;
      if (
        ae instanceof HTMLInputElement ||
        ae instanceof HTMLTextAreaElement ||
        (ae instanceof HTMLElement && ae.isContentEditable)
      )
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        setOpenFile(null);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goAdjacent(1);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goAdjacent(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [openFile, goAdjacent, applySwipe]);

  useLayoutEffect(() => {
    if (!openFile) return;
    if (openTrigger.current !== "click") return;
    const origin = openOriginRect.current;
    const el = mainImgRef.current;
    if (!origin || !el) return;

    const final = el.getBoundingClientRect();
    if (final.width === 0 || final.height === 0) return;

    const scaleX = origin.width / final.width;
    const scaleY = origin.height / final.height;
    const dx =
      origin.left + origin.width / 2 - (final.left + final.width / 2);
    const dy =
      origin.top + origin.height / 2 - (final.top + final.height / 2);

    el.style.transition = "none";
    el.style.transform = `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`;

    const raf = requestAnimationFrame(() => {
      el.style.transition = "transform 0.55s cubic-bezier(0.32, 0.72, 0, 1)";
      el.style.transform = "translate(0, 0) scale(1, 1)";
    });

    return () => {
      cancelAnimationFrame(raf);
      el.style.transition = "";
      el.style.transform = "";
    };
  }, [openFile]);

  const openIndex = openFile ? images.indexOf(openFile) : -1;
  const canNavigate = Boolean(openFile) && images.length > 1;

  const layout = useMemo((): LayoutItem[] => {
    return images.map((name, i) => {
      const seed = hashSeed(name) + i;
      const u = (k: number) => seededUnit(seed, k);
      const leftPct = 4 + u(1) * 72;
      const topPct = 6 + u(2) * 65;
      const rot = (u(3) - 0.5) * 16;
      const baseZ = 10 + Math.floor(u(4) * 80);
      const width = 120 + u(5) * 100;
      return { name, leftPct, topPct, rot, baseZ, width };
    });
  }, [images]);

  const paintCard = useCallback((name: string) => {
    const el = cardRefs.current[name];
    if (!el) return;
    const o = offsetRef.current[name] ?? { dx: 0, dy: 0 };
    const rot = el.dataset.rot ?? "0";
    el.style.transform = `translate3d(${o.dx}px, ${o.dy}px, 0) rotate(${rot}deg)`;
  }, []);

  const onPointerMove = useCallback((e: PointerEvent) => {
    const inter = interaction.current;

    if (inter && !inter.isDrag && dragging.current === null) {
      const dx = e.clientX - inter.startX;
      const dy = e.clientY - inter.startY;
      if (dx * dx + dy * dy >= DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) {
        inter.isDrag = true;
        dragging.current = inter.name;
        zCounter.current += 1;
        zRef.current[inter.name] = zCounter.current;
        const el = cardRefs.current[inter.name];
        if (el) el.style.zIndex = String(zCounter.current + Number(el.dataset.baseZ ?? 0));
        lastPtr.current = { x: e.clientX, y: e.clientY };
      }
      return;
    }

    const id = dragging.current;
    if (!id) return;
    const pdx = e.clientX - lastPtr.current.x;
    const pdy = e.clientY - lastPtr.current.y;
    lastPtr.current = { x: e.clientX, y: e.clientY };
    const cur = offsetRef.current[id] ?? { dx: 0, dy: 0 };
    offsetRef.current[id] = { dx: cur.dx + pdx, dy: cur.dy + pdy };
    // One DOM write per frame, however many pointer events arrive.
    if (!dragRaf.current) {
      dragRaf.current = requestAnimationFrame(() => {
        dragRaf.current = 0;
        if (dragging.current) paintCard(dragging.current);
      });
    }
  }, [paintCard]);

  const onPointerUpWindow = useCallback(() => {
    const inter = interaction.current;
    if (inter && !inter.isDrag && dragging.current === null) {
      navDirRef.current = 1;
      const cardImg = thumbImgRefs.current[inter.name];
      openOriginRect.current = cardImg ? cardImg.getBoundingClientRect() : null;
      openTrigger.current = "click";
      setOpenFile(inter.name);
    }
    if (dragging.current) {
      cancelAnimationFrame(dragRaf.current);
      dragRaf.current = 0;
      paintCard(dragging.current);
    }
    dragging.current = null;
    interaction.current = null;
  }, [paintCard]);

  useEffect(() => {
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUpWindow);
    window.addEventListener("pointercancel", onPointerUpWindow);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUpWindow);
      window.removeEventListener("pointercancel", onPointerUpWindow);
    };
  }, [onPointerMove, onPointerUpWindow]);

  const onCardPointerDown = (name: string, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    interaction.current = {
      name,
      startX: e.clientX,
      startY: e.clientY,
      isDrag: false,
    };
    lastPtr.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onCardPointerUp = (_name: string, e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore double-release */
    }
  };

  const handleViewerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canNavigate) return;
    viewerSwipeStart.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
    };
    viewerSwiping.current = false;
    viewerSwipeDirection.current = null;
    applySwipe(0, 0, false);
  };

  const handleViewerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canNavigate || !viewerSwipeStart.current) return;
    
    const dx = e.clientX - viewerSwipeStart.current.x;
    const dy = e.clientY - viewerSwipeStart.current.y;
    
    // Detect swipe direction if not yet determined
    if (!viewerSwiping.current && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      if (Math.abs(dx) > Math.abs(dy) * 1.5) {
        // More horizontal than vertical
        viewerSwipeDirection.current = "horizontal";
        viewerSwiping.current = true;
      } else if (Math.abs(dy) > Math.abs(dx) * 1.5) {
        // More vertical than horizontal
        viewerSwipeDirection.current = "vertical";
        viewerSwiping.current = true;
      } else {
        // Ambiguous direction, cancel swipe
        viewerSwipeStart.current = null;
        return;
      }
    }
    
    if (viewerSwiping.current) {
      if (viewerSwipeDirection.current === "horizontal") {
        // Apply smooth resistance curve at boundaries for horizontal swipe
        let swipeX = dx;
        const maxSwipe = window.innerWidth * 0.5;
        if (Math.abs(swipeX) > maxSwipe) {
          const excess = Math.abs(swipeX) - maxSwipe;
          // Smoother resistance curve using logarithmic function
          const resistance = maxSwipe + Math.log(1 + excess) * 30;
          swipeX = Math.sign(swipeX) * resistance;
        }
        applySwipe(swipeX, 0, false);
      } else if (viewerSwipeDirection.current === "vertical") {
        // Only allow downward swipe to close, smooth resistance for upward
        let swipeY = dy;
        if (swipeY < 0) {
          // Upward swipe - strong resistance with smooth curve
          swipeY = -Math.log(1 + Math.abs(swipeY)) * 15;
        } else {
          // Downward swipe - allow but with smooth resistance curve at the end
          const maxSwipe = window.innerHeight * 0.6;
          if (swipeY > maxSwipe) {
            const excess = swipeY - maxSwipe;
            swipeY = maxSwipe + Math.log(1 + excess) * 40;
          }
        }
        applySwipe(0, swipeY, false);
      }
    }
  };

  const handleViewerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canNavigate || !viewerSwipeStart.current) return;
    
    const dx = e.clientX - viewerSwipeStart.current.x;
    const dy = e.clientY - viewerSwipeStart.current.y;
    const dt = Date.now() - viewerSwipeStart.current.time;
    
    if (viewerSwiping.current && viewerSwipeDirection.current === "horizontal") {
      // Handle horizontal swipe for navigation - more sensitive thresholds
      const velocity = Math.abs(dx) / dt; // pixels per ms
      const swipeThreshold = window.innerWidth * 0.2; // Reduced from 0.25
      const velocityThreshold = 0.25; // Reduced from 0.3
      
      if (Math.abs(dx) > swipeThreshold || velocity > velocityThreshold) {
        if (dx > 0) {
          // Swiped right, go to previous
          navDirRef.current = -1;
          goAdjacent(-1);
        } else {
          // Swiped left, go to next
          navDirRef.current = 1;
          goAdjacent(1);
        }
      } else {
        // Animate back to center with spring
        applySwipe(0, 0, true);
        setTimeout(() => {
          viewerSwipeStart.current = null;
          viewerSwiping.current = false;
          viewerSwipeDirection.current = null;
        }, 450);
        return;
      }
    } else if (viewerSwiping.current && viewerSwipeDirection.current === "vertical") {
      // Handle vertical swipe to close - more sensitive
      const velocity = dy / dt; // pixels per ms (positive = downward)
      const swipeThreshold = window.innerHeight * 0.12; // Reduced from 0.15
      const velocityThreshold = 0.25; // Reduced from 0.3
      
      if (dy > swipeThreshold || (dy > 0 && velocity > velocityThreshold)) {
        // Swiped down sufficiently, close the viewer
        setOpenFile(null);
      } else {
        // Animate back to original position with spring
        applySwipe(0, 0, true);
        setTimeout(() => {
          viewerSwipeStart.current = null;
          viewerSwiping.current = false;
          viewerSwipeDirection.current = null;
        }, 450);
        return;
      }
    } else if (!viewerSwiping.current) {
      // It was a click/tap, not a swipe
      const clickX = e.clientX;
      const screenWidth = window.innerWidth;
      if (clickX < screenWidth / 2) {
        navDirRef.current = -1;
        goAdjacent(-1);
      } else {
        navDirRef.current = 1;
        goAdjacent(1);
      }
    }
    
    // Reset swipe state
    viewerSwipeStart.current = null;
    viewerSwiping.current = false;
    viewerSwipeDirection.current = null;
    applySwipe(0, 0, true);
  };

  const blockViewer =
    portalReady &&
    typeof document !== "undefined" &&
    createPortal(
      <AnimatePresence>
        {openFile ? (
          <motion.div
            key="graphic-viewer-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ 
              duration: 0.35, 
              ease: [0.32, 0.72, 0, 1],
            }}
            className="fixed inset-0 z-[10050] flex flex-col bg-background"
            aria-modal="true"
            role="dialog"
            aria-labelledby="graphic-block-title"
          >
            {/* Window chrome — same traffic lights as thumbnail cards */}
            <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-muted/50 px-2">
              <button
                type="button"
                className="group flex size-5 items-center justify-center"
                aria-label="Close"
                onClick={() => setOpenFile(null)}
              >
                <span className="size-2.5 rounded-full bg-[#ff5f57]/90 transition-opacity group-hover:opacity-80" />
              </button>
              <span className="flex size-5 items-center justify-center" aria-hidden>
                <span className="size-2.5 rounded-full bg-[#febc2e]/90" />
              </span>
              <span className="flex size-5 items-center justify-center" aria-hidden>
                <span className="size-2.5 rounded-full bg-[#28c840]/90" />
              </span>
              <span
                id="graphic-block-title"
                className="ml-1 min-w-0 flex-1 truncate font-helveticaNowTextRegular text-type-micro normal-case text-muted-foreground"
              >
                {displayName(openFile)}
              </span>
              {canNavigate && openIndex >= 0 ? (
                <span
                  className="mr-1 shrink-0 tabular-nums font-helveticaNowTextRegular text-type-micro normal-case text-muted-foreground"
                  aria-live="polite"
                >
                  {openIndex + 1}/{images.length}
                </span>
              ) : null}
            </div>

            {/* Editorial-style fullscreen slideshow */}
            <div
              className={cn(
                "relative flex min-h-0 flex-1 items-center gap-6 px-layout py-8 lg:gap-10 lg:py-12",
                canNavigate && "cursor-pointer touch-none",
              )}
              onPointerDown={handleViewerPointerDown}
              onPointerMove={handleViewerPointerMove}
              onPointerUp={handleViewerPointerUp}
              onPointerCancel={handleViewerPointerUp}
              ref={swipeShellRef}
            >
              {/* Previous asset — small preview to the left, for orientation */}
              <AnimatePresence>
                {prevFile ? (
                  <motion.div
                    key={prevFile}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 0.5, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
                    className="hidden shrink-0 lg:block"
                    style={{ width: "16%", maxWidth: 160 }}
                    aria-hidden
                  >
                    <img
                      src={dgThumbSrc(prevFile)}
                      alt=""
                      className="block h-auto max-h-[60vh] w-full rounded-sm object-contain"
                      draggable={false}
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>

              {/* Current asset — main, aligned to the right */}
              <div
                className="relative flex h-full min-w-0 flex-1 items-center justify-start will-change-transform lg:justify-end"
                ref={swipeLayerRef}
              >
                {/* `initial={false}` skips the fade/scale for the very first
                    image (opening from a card click): that one instead grows
                    out of the clicked card's exact on-screen rect, via the
                    manual FLIP effect above driving the img's own transform. */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={openFile}
                    initial={{ opacity: 0, scale: 0.93 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.93 }}
                    transition={{
                      duration: 0.22,
                      ease: [0.32, 0.72, 0, 1],
                    }}
                    className="relative flex h-full max-h-full max-w-full items-center"
                  >
                    <img
                      ref={mainImgRef}
                      src={dgViewSrc(openFile)}
                      alt={displayName(openFile)}
                      className="block h-full max-h-full w-auto max-w-full object-contain"
                      decoding="async"
                      draggable={false}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = dgFullSrc(openFile);
                      }}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>,
      document.body,
    );

  return (
    <>
      {blockViewer}
      <div
        className={cn(
          "pointer-events-auto absolute inset-0 z-10 overflow-hidden",
          "bg-[linear-gradient(165deg,rgb(245_245_245/0.9)_0%,rgb(235_235_235/0.95)_40%,rgb(228_228_228/1)_100%)]",
          className,
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "radial-gradient(circle at center, rgb(128 128 128 / 0.22) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        />

        {layout.map((item) => {
          const o = offsetRef.current[item.name] ?? { dx: 0, dy: 0 };
          const z = (zRef.current[item.name] ?? 0) + item.baseZ;
          return (
            <div
              key={item.name}
              ref={(el) => {
                cardRefs.current[item.name] = el;
              }}
              data-rot={item.rot}
              data-base-z={item.baseZ}
              className="absolute touch-none will-change-transform"
              style={{
                left: `${item.leftPct}%`,
                top: `${item.topPct}%`,
                width: item.width,
                maxWidth: "min(42vw, 220px)",
                zIndex: z,
                transform: `translate3d(${o.dx}px, ${o.dy}px, 0) rotate(${item.rot}deg)`,
              }}
              onPointerDown={(e) => onCardPointerDown(item.name, e)}
              onPointerUp={(e) => onCardPointerUp(item.name, e)}
            >
              <div
                className={cn(
                  "cursor-grab overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_12px_40px_-12px_rgba(0,0,0,0.35)]",
                  "ring-1 ring-inset ring-white/30 ",
                  "active:cursor-grabbing",
                )}
              >
                <div className="flex h-6 shrink-0 cursor-grab items-center gap-1 border-b border-border/60 bg-muted/50 px-1.5">
                  <span className="size-2 rounded-full bg-[#ff5f57]/90" />
                  <span className="size-2 rounded-full bg-[#febc2e]/90" />
                  <span className="size-2 rounded-full bg-[#28c840]/90" />
                  <span className="ml-1.5 truncate font-helveticaNowTextRegular text-type-micro normal-case text-muted-foreground">
                    {displayName(item.name)}
                  </span>
                </div>
                <div className="w-full cursor-zoom-in bg-muted leading-none">
                  {/* Thumb for cards (~440px); full asset only in the lightbox.
                      Ref lets the "open" transition read this exact card's
                      on-screen rect so the fullscreen image can grow from it. */}
                  <img
                    ref={(el) => {
                      thumbImgRefs.current[item.name] = el;
                    }}
                    src={dgThumbSrc(item.name)}
                    alt=""
                    className="block h-auto w-full max-w-full select-none"
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = dgFullSrc(item.name);
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
