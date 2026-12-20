"use client";

import {
  useEffect, useState, useRef, useCallback, useLayoutEffect,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

const MAX_FILES = 18;

type OriginRect = { left: number; top: number; width: number; height: number };

function displayName(filename: string): string {
  return filename.replace(/\.[^.]+$/, "");
}

/** Card preview — pre-generated via `npm run thumbs:dg` (440px JPEG). */
/** Visible label: always lowercase (the file name stays untouched for URLs). */
function label(filename: string): string {
  // "01_flores.jpg" -> "flores": the row index already shows the number.
  return displayName(filename).replace(/^\d+_/, "").toLowerCase();
}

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
  /** Archive selection (left rows) — shown large on the right. */
  const [selected, setSelected] = useState<string | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const artRef = useRef<HTMLDivElement | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null);
  /** The previously viewed asset — shown small to the left of the current one. */
  const [prevFile, setPrevFile] = useState<string | null>(null);
  const prevFileRef = useRef<string | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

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

  const current = selected && images.includes(selected) ? selected : images[0] ?? null;
  const currentIndex = current ? images.indexOf(current) : -1;

  const openCurrent = useCallback(() => {
    if (!current) return;
    navDirRef.current = 1;
    const el = heroImgRef.current;
    openOriginRect.current = el ? el.getBoundingClientRect() : null;
    openTrigger.current = "click";
    setOpenFile(current);
  }, [current]);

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
                {label(openFile)}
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
              <div
                className="hidden shrink-0 lg:block"
                style={{ width: "16%", maxWidth: 160 }}
                aria-hidden
              >
                {prevFile ? (
                  <img
                    key={prevFile}
                    src={dgThumbSrc(prevFile)}
                    alt=""
                    className="block h-auto max-h-[60vh] w-full rounded-sm object-contain opacity-50"
                    draggable={false}
                  />
                ) : null}
              </div>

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
                      alt={label(openFile)}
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

  const pad = (n: number) => String(n + 1).padStart(2, "0");
  const ext = (name: string) => (name.split(".").pop() ?? "").toLowerCase();

  return (
    <>
      {blockViewer}
      <div
        className={cn(
          "pointer-events-auto relative z-10 -mx-[var(--layout-gutter)] w-[calc(100%+2*var(--layout-gutter))] overflow-hidden lg:absolute lg:inset-0 lg:mx-0 lg:w-auto",
          "bg-[linear-gradient(165deg,rgb(250_250_250)_0%,rgb(246_246_246)_100%)]",
          className,
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.2]"
          style={{
            backgroundImage:
              "radial-gradient(circle at center, rgb(128 128 128 / 0.22) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        />

        <div className="relative grid min-h-0 grid-cols-1 gap-x-[var(--layout-gap)] gap-y-8 px-layout pb-12 pt-[calc(var(--nav-height)+var(--space-4))] lg:h-full lg:grid-cols-12 lg:gap-y-6 lg:pb-10 lg:pt-[calc(var(--nav-height)+var(--space-8))]">
          {/* Right — artwork, large */}
          <div ref={artRef}
            className="order-1 flex min-h-0 scroll-mt-[calc(var(--nav-height)+var(--space-2))] flex-col lg:order-2 lg:col-span-6 lg:col-start-7">
            <div className="flex min-h-0 w-full max-w-full flex-1 flex-col lg:w-fit">
            <div className="flex min-h-0 items-start justify-start">
              {current ? (
                <motion.button
                  key={current}
                  type="button"
                  onClick={openCurrent}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
                  className="block max-w-full cursor-zoom-in bg-transparent p-0"
                  aria-label={`Open ${label(current)}`}
                >
                  <img
                    ref={heroImgRef}
                    src={dgViewSrc(current)}
                    alt={label(current)}
                    className="block h-auto max-h-[68dvh] w-auto max-w-full select-none lg:max-h-[calc(100dvh-var(--nav-height)-7rem)]"
                    draggable={false}
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = dgFullSrc(current);
                    }}
                  />
                </motion.button>
              ) : null}
            </div>
            {current ? (
              <div className="mt-3 flex shrink-0 items-baseline justify-start gap-6 font-helveticaNowTextRegular text-type-micro normal-case text-muted-foreground">
                <span>{label(current)}</span>
                <span>
                  {pad(currentIndex)} / {String(images.length).padStart(2, "0")}
                </span>
              </div>
            ) : null}
            </div>
          </div>

          {/* Left — archive index, one row per file */}
          <div className="order-2 flex min-h-0 flex-col lg:order-1 lg:col-span-6">
            <div className="flex shrink-0 items-baseline justify-between border-b border-foreground/80 pb-2 font-helveticaNowTextRegular text-type-micro normal-case text-muted-foreground">
              <span>Archive</span>
              <span>{String(images.length).padStart(2, "0")} files</span>
            </div>
            <ul
              className="min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain"
              role="listbox"
              aria-label="Archive"
            >
              {images.map((name, i) => {
                const active = name === current;
                return (
                  <li key={name} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelected(name)}
                      onFocus={() => setSelected(name)}
                      onClick={() => {
                        setSelected(name);
                        if (window.innerWidth < 1024) artRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      onDoubleClick={openCurrent}
                      className={cn(
                        "grid min-h-11 w-full cursor-pointer grid-cols-[2.5rem_1fr_auto] items-baseline gap-2 border-b border-border/70 py-3 text-left lg:min-h-0 lg:py-2 outline-none transition-colors duration-150",
                        "font-helveticaNowDisplayBold text-type-0 focus-visible:ring-1 focus-visible:ring-ring",
                        active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="font-helveticaNowTextRegular text-type-micro tabular-nums">
                        {pad(i)}
                      </span>
                      <span className="truncate">{label(name)}</span>
                      <span className="font-helveticaNowTextRegular text-type-micro">
                        {active ? "\u2192" : ext(name)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
