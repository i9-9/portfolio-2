"use client";

import { useState, lazy, Suspense, useRef, useEffect, useLayoutEffect } from "react";
import dynamic from "next/dynamic";
import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  editorialNavType,
} from "@/lib/editorial-cta";
import { cn } from "@/lib/utils";
import { isFigmaCapture } from "@/lib/figma-capture";
import {
  SPLASH_SESSION_KEY,
  useSplashHandoff,
} from "@/lib/splash/SplashHandoffContext";
import {
  landingHashId,
  scrollToLandingHashReliable,
} from "@/lib/scroll/landingHash";
import { getLandingLenis } from "@/lib/scroll/lenisStore";
import { EASE_OUT_EXPO, FOOTER_PARALLAX_TRAVEL, MOBILE_PARALLAX_TRAVEL } from "@/lib/motion/easing";
import {
} from "@/lib/motion/clip-reveal";
import { PageReveal } from "@/components/splash/PageReveal";
import { ContactFooterMarquee } from "@/components/portfolio/ContactFooterMarquee";
import { ScrollProgress } from "@/components/portfolio/ScrollProgress";
import { CustomCursor } from "@/components/portfolio/CustomCursor";
import { AnimatedLine } from "@/components/portfolio/AnimatedLine";

const GeometricFlowCard = lazy(() => import("@/components/GeometricFlowCard"));

function GraphicHeroFallback({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-0 overflow-hidden",
        "bg-[linear-gradient(165deg,rgb(245_245_245/0.9)_0%,rgb(235_235_235/0.95)_40%,rgb(228_228_228/1)_100%)]",
        className,
      )}
      aria-hidden
    />
  );
}

const GraphicDesktopHero = dynamic(
  () =>
    import("@/components/portfolio/GraphicDesktopHero").then((m) => ({
      default: m.GraphicDesktopHero,
    })),
  { ssr: false, loading: () => <GraphicHeroFallback /> },
);

const ContactFormModal = dynamic(
  () => import("@/components/ContactFormModal").then((m) => ({ default: m.ContactFormModal })),
  { ssr: false },
);

const WOHL_STUDIO_URL = "https://wohl.co/";

export function PortfolioPageInner() {
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [contactModalLoaded, setContactModalLoaded] = useState(false);
  const { t, language } = useLanguage();

  useLayoutEffect(() => {
    if (isContactOpen) setContactModalLoaded(true);
  }, [isContactOpen]);

  const heroReduced = useReducedMotion();
  const {
    notifyHeroVisualReady,
  } = useSplashHandoff();

  /**
   * During first-visit splash: mount p5/graphic under the overlay so the loader
   * can wait for a real first frame. On skip (session / reduced motion): idle-defer.
   */
  const [heavyVisualsReady, setHeavyVisualsReady] = useState(false);
  useLayoutEffect(() => {
    if (heroReduced === null) return;

    let skipSplash = !!heroReduced;
    try {
      skipSplash =
        skipSplash ||
        window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    } catch {
      skipSplash = true;
    }

    if (!skipSplash) {
      setHeavyVisualsReady(true);
      return;
    }

    if (heroReduced) {
      notifyHeroVisualReady();
      setHeavyVisualsReady(true);
      return;
    }

    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const enable = () => {
      if (!cancelled) setHeavyVisualsReady(true);
    };

    const ric = window.requestIdleCallback?.bind(window);
    if (ric) {
      idleId = ric(enable, { timeout: 1800 });
    } else {
      timeoutId = setTimeout(enable, 200);
    }

    return () => {
      cancelled = true;
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, [heroReduced, notifyHeroVisualReady]);

  // /#contact from case study CTA — scroll once #contact is mounted, open modal
  useEffect(() => {
    let cancelScroll: (() => void) | undefined;

    const applyLandingHash = () => {
      const hash = window.location.hash;
      const id = landingHashId(hash);
      if (!id) return;

      // Contact is the form modal (no page section to scroll to).
      if (id === "contact") {
        setContactModalLoaded(true);
        setIsContactOpen(true);
        return;
      }

      // Soft-nav from /work/* races Next scroll-to-top — reliable/instant scroll.
      cancelScroll?.();
      cancelScroll = scrollToLandingHashReliable(hash, {
        getLenis: getLandingLenis,
      });
    };

    applyLandingHash();
    window.dispatchEvent(new Event("landing:sections-ready"));
    const openContact = () => {
      setContactModalLoaded(true);
      setIsContactOpen(true);
    };
    window.addEventListener("hashchange", applyLandingHash);
    window.addEventListener("landing:open-contact", openContact);
    return () => {
      cancelScroll?.();
      window.removeEventListener("hashchange", applyLandingHash);
      window.removeEventListener("landing:open-contact", openContact);
    };
  }, []);

  /** Detect mobile for reduced parallax travel distance */
  const [isMobile, setIsMobile] = useState(false);
  useLayoutEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const aboutRef = useRef(null);
  const marqueeBandRef = useRef<HTMLDivElement | null>(null);
  const marqueeAnchorRef = useRef<HTMLDivElement | null>(null);
  const sep2Ref = useRef(null);
  const [marqueePinned, setMarqueePinned] = useState(false);

  const figmaCapture = isFigmaCapture();
  const aboutInViewRaw = useInView(aboutRef, { once: true, margin: "-10%" });
  const sep2InViewRaw = useInView(sep2Ref, { once: true, margin: "-5%" });
  const aboutInView = figmaCapture || aboutInViewRaw;
  const sep2InView = figmaCapture || sep2InViewRaw;

  useLayoutEffect(() => {
    const el = marqueeBandRef.current;
    if (!el) return;
    const sync = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) {
        document.documentElement.style.setProperty("--contact-marquee-h", `${h}px`);
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sync);
      document.documentElement.style.removeProperty("--contact-marquee-h");
    };
  }, [heroReduced, language]);

  /**
   * After projects: marquee sits in normal flow. Once it reaches the bottom of
   * the viewport, pin it fixed there for the rest of the page downward.
   */
  useEffect(() => {
    const anchor = marqueeAnchorRef.current;
    if (!anchor) return;

    const update = () => {
      const bandH =
        marqueeBandRef.current?.offsetHeight ||
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            "--contact-marquee-h",
          ),
        ) ||
        0;
      // Pin when the in-flow slot has scrolled up to (or past) the viewport bottom.
      setMarqueePinned(
        anchor.getBoundingClientRect().top <= window.innerHeight - bandH,
      );
    };

    update();
    document.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", update);

    const io = new IntersectionObserver(update, { threshold: [0, 1] });
    io.observe(anchor);

    let offLenis: (() => void) | undefined;
    const attachLenis = () => {
      const lenis = getLandingLenis();
      if (!lenis || offLenis) return true;
      lenis.on("scroll", update);
      offLenis = () => lenis.off("scroll", update);
      return true;
    };
    attachLenis();
    const lenisPoll = window.setInterval(() => {
      if (attachLenis()) window.clearInterval(lenisPoll);
    }, 150);
    const lenisPollStop = window.setTimeout(() => window.clearInterval(lenisPoll), 4000);

    return () => {
      document.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
      io.disconnect();
      offLenis?.();
      window.clearInterval(lenisPoll);
      window.clearTimeout(lenisPollStop);
    };
  }, []);

  /**
   * Work section parallax — optimized for all devices. Uses reduced travel
   * on mobile (-50%) for better performance. Forces GPU acceleration via
   * translate3d. Scroll-locked: no spring, no ease — smoothing comes from Lenis.
   */
  const parallaxTravel = isMobile ? MOBILE_PARALLAX_TRAVEL : FOOTER_PARALLAX_TRAVEL;

  /**
   * About section parallax — optimized for all devices. Uses reduced travel
   * on mobile (-50%) for better performance. Forces GPU acceleration via
   * translate3d. Scroll-locked: no spring, no ease — smoothing comes from Lenis.
   */
  const { scrollYProgress: aboutProgress } = useScroll({
    target: aboutRef,
    offset: ["start end", "end end"],
  });
  const aboutParallaxY = useTransform(
    aboutProgress,
    [0, 1],
    [parallaxTravel, "0%"],
  );
  // Convert to translate3d for GPU acceleration
  const aboutTransform = useTransform(
    aboutParallaxY,
    (y) => `translate3d(0, ${y}, 0)`
  );

  /**
   * Footer reveal — optimized for all devices. Uses reduced travel
   * on mobile (-50%) for better performance. Forces GPU acceleration via
   * translate3d. Scroll-locked: no spring, no ease — smoothing comes from Lenis.
   */
  return (
    <div className="min-h-screen bg-background lg:cursor-none relative">
      <PageReveal />
      <ScrollProgress />
      <CustomCursor />

      <section className="hero-band relative isolate flex flex-col overflow-hidden px-layout">
        {heavyVisualsReady ? (
          <GraphicDesktopHero onReady={notifyHeroVisualReady} />
        ) : (
          <GraphicHeroFallback />
        )}
      </section>

      <div ref={sep2Ref}>
        <AnimatedLine inView={sep2InView} />
      </div>

      {/*
        In-flow after projects. When this slot hits the viewport bottom, the band
        switches to position:fixed and stays pinned for the rest of the page.
      */}
      <div ref={marqueeAnchorRef}>
        <div
          ref={marqueeBandRef}
          className={cn(
            "bg-[#DFFF4D] text-neutral-950",
            marqueePinned && "contact-cta-marquee-fixed",
          )}
        >
          {heroReduced ? (
            <p className="px-4 py-[var(--contact-marquee-py)] text-center font-helveticaNowTextRegular text-type-micro normal-case leading-none">
              {t("contact.marquee")}
            </p>
          ) : (
            <ContactFooterMarquee text={t("contact.marquee")} />
          )}
        </div>
        {marqueePinned ? (
          <div
            className="pointer-events-none"
            style={{ height: "var(--contact-marquee-h)" }}
            aria-hidden
          />
        ) : null}
      </div>

      <section
        id="about"
        ref={aboutRef}
        className="relative overflow-hidden bg-background pb-[var(--contact-marquee-h)]"
      >
        <motion.div
          style={heroReduced ? undefined : { transform: aboutTransform }}
          className="px-layout py-20 grid grid-cols-1 lg:grid-cols-12 gap-x-6 gap-y-12"
        >
          <motion.p
            initial={figmaCapture ? false : { opacity: 0, y: 16 }}
            animate={aboutInView ? { opacity: 1, y: 0 } : {}}
            transition={{
              duration: figmaCapture ? 0 : 1,
              ease: EASE_OUT_EXPO,
            }}
            className={cn(
              editorialNavType,
              "!text-[length:var(--type-name-nav)] glyph-center lg:col-span-2 self-start inline-block w-fit bg-foreground pl-[0.08em] pr-[0.02em] py-[0.15em] text-background",
            )}
          >
            {t("about.title")}
          </motion.p>

          <motion.p
            className="lg:col-span-4 text-type-body font-helveticaNowTextRegular text-muted-foreground leading-relaxed"
            initial={figmaCapture ? false : { opacity: 0, y: 20 }}
            animate={aboutInView ? { opacity: 1, y: 0 } : {}}
            transition={{
              duration: figmaCapture ? 0 : 1.1,
              delay: figmaCapture ? 0 : 0.12,
              ease: EASE_OUT_EXPO,
            }}
          >
            {t("about.p1")}
            <a
              href={WOHL_STUDIO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground/90 underline decoration-muted-foreground/50 underline-offset-2 transition-colors hover:text-foreground hover:decoration-foreground/50"
            >
              {t("contact.blurbWohl")}
            </a>
            {t("about.p2")}
            <br className="lg:hidden" />{" "}
            {t("about.freelance")}
          </motion.p>

          <motion.div
            initial={figmaCapture ? false : { opacity: 0, y: 20 }}
            animate={aboutInView ? { opacity: 1, y: 0 } : {}}
            transition={{
              duration: figmaCapture ? 0 : 1.1,
              delay: figmaCapture ? 0 : 0.24,
              ease: EASE_OUT_EXPO,
            }}
            className="lg:col-span-3 lg:col-start-10"
          >
            {aboutInView ? (
              <Suspense
                fallback={
                  <div className="w-full aspect-square bg-muted/50 animate-pulse" />
                }
              >
                <GeometricFlowCard />
              </Suspense>
            ) : (
              <div className="w-full aspect-square bg-muted/50" aria-hidden />
            )}
          </motion.div>
        </motion.div>
      </section>

      {contactModalLoaded ? (
        <ContactFormModal
          isOpen={isContactOpen}
          onClose={() => setIsContactOpen(false)}
        />
      ) : null}
    </div>
  );
}
