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
  contactKickerType,
  editorialNavMuted,
  editorialNavPrimary,
  editorialNavType,
  editorialRail,
  editorialTypeBox,
} from "@/lib/editorial-cta";
import { Toast } from "@/components/ui/toast";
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
import { ArrowRight } from "lucide-react";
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

/** Contact CTAs — content-sized, base type step, compact pad (not full-width rails). */
const contactButtonClass =
  "!w-fit max-w-full justify-start !px-4 !py-2.5 !text-[length:var(--type-0)] lg:!px-5 lg:!py-3";

export function PortfolioPageInner() {
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [contactModalLoaded, setContactModalLoaded] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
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

      // Soft-nav from /work/* races Next scroll-to-top — reliable/instant scroll.
      cancelScroll?.();
      cancelScroll = scrollToLandingHashReliable(hash, {
        getLenis: getLandingLenis,
      });

      if (id === "contact") {
        setContactModalLoaded(true);
        setIsContactOpen(true);
      }
    };

    applyLandingHash();
    window.dispatchEvent(new Event("landing:sections-ready"));
    window.addEventListener("hashchange", applyLandingHash);
    return () => {
      cancelScroll?.();
      window.removeEventListener("hashchange", applyLandingHash);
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

  const contactSocials = [
    { href: "https://github.com/i9-9", label: "GitHub" },
    {
      href: "https://www.linkedin.com/in/ivan-nevares/",
      label: "LinkedIn",
    },
    { href: "https://www.behance.net/ivan_nevares", label: "Behance" },
    { href: "https://dribbble.com/i9i9", label: "Dribbble" },
  ] as const;

  const aboutRef = useRef(null);
  const contactRef = useRef<HTMLElement | null>(null);
  const marqueeBandRef = useRef<HTMLDivElement | null>(null);
  const marqueeAnchorRef = useRef<HTMLDivElement | null>(null);
  const sep2Ref = useRef(null);
  const sep3Ref = useRef(null);
  const [marqueePinned, setMarqueePinned] = useState(false);

  const figmaCapture = isFigmaCapture();
  const aboutInViewRaw = useInView(aboutRef, { once: true, margin: "-10%" });
  const contactInViewRaw = useInView(contactRef, { once: true, margin: "-10%" });
  const sep2InViewRaw = useInView(sep2Ref, { once: true, margin: "-5%" });
  const sep3InViewRaw = useInView(sep3Ref, { once: true, margin: "-5%" });
  const aboutInView = figmaCapture || aboutInViewRaw;
  const contactInView = figmaCapture || contactInViewRaw;
  const sep2InView = figmaCapture || sep2InViewRaw;
  const sep3InView = figmaCapture || sep3InViewRaw;

  useEffect(() => {
    if (contactInView) setContactModalLoaded(true);
  }, [contactInView]);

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
  const { scrollYProgress: footerProgress } = useScroll({
    target: contactRef,
    offset: ["start end", "end end"],
  });
  const footerParallaxY = useTransform(
    footerProgress,
    [0, 1],
    [parallaxTravel, "0%"],
  );
  // Convert to translate3d for GPU acceleration
  const footerTransform = useTransform(
    footerParallaxY,
    (y) => `translate3d(0, ${y}, 0)`
  );

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText("ivannevares9@gmail.com");
      setToastMessage(t("contact.mailCopied"));
    } catch {
      setToastMessage(t("contact.mailCopyFailed"));
    }
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const isEn = language === "en";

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
            <p className="px-4 py-[var(--contact-marquee-py)] text-center font-helveticaNowTextRegular text-type-micro normal-case leading-none tracking-[-0.02em]">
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
        className="relative overflow-hidden bg-background"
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
              "glyph-center lg:col-span-2 self-start inline-block w-fit bg-foreground pl-[0.08em] pr-[0.02em] py-[0.15em] text-background",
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

      <div ref={sep3Ref}>
        <AnimatedLine inView={sep3InView} />
      </div>

      <footer
        id="contact"
        ref={contactRef}
        className="relative flex min-h-[calc(100dvh-var(--nav-height))] flex-col overflow-hidden bg-background pb-[var(--contact-marquee-h)]"
      >
        <motion.div
          style={heroReduced ? undefined : { transform: footerTransform }}
          className="relative z-[1] flex flex-1 flex-col"
        >
          {/*
            Vertical contact: kicker + stamp on top, actions on the floor.
            Desktop: socials 4-col left · mail + message stacked right.
          */}
          <div
            className={cn(
              "relative flex flex-1 flex-col justify-between px-layout",
              "gap-[var(--contact-block-gap)]",
              "pt-[var(--contact-pad-top)] pb-[var(--contact-pad-bottom)]",
            )}
          >
            <motion.div
              initial={figmaCapture ? false : { opacity: 0, y: 16 }}
              animate={
                contactInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }
              }
              transition={{
                duration: figmaCapture ? 0 : 1,
                delay: figmaCapture ? 0 : 0.08,
                ease: EASE_OUT_EXPO,
              }}
              className="flex w-full flex-wrap items-center gap-x-[var(--contact-kicker-gap-x)] gap-y-[var(--contact-kicker-gap-y)]"
            >
              <div className={contactKickerType}>
                <span className="block">
                  <span className="block lg:inline">
                    {t("contact.kickerLine1a")}
                  </span>
                  <span
                    className="contact-kicker__sep hidden lg:inline"
                    aria-hidden
                  >
                    ·
                  </span>
                  <span className="block lg:inline">
                    {t("contact.kickerLine1b")}
                  </span>
                </span>
                <span className="block">{t("contact.kickerLine2")}</span>
              </div>
              <span
                className="hidden h-px min-w-[3rem] flex-1 bg-foreground/25 lg:block"
                aria-hidden
              />
              <p className="basis-full shrink-0 font-helveticaNowDisplayBold normal-case tracking-[-0.02em] text-type-micro tabular-nums text-muted-foreground lg:optical-edge-end lg:ml-auto lg:basis-auto">
                {t("contact.stamp")}
              </p>
            </motion.div>

            <div className="mt-auto flex flex-col gap-[var(--contact-stack-gap)] lg:grid lg:grid-cols-12 lg:items-end lg:gap-x-6 lg:gap-y-0">
              <div className="flex flex-col gap-[var(--contact-label-gap)] lg:col-span-4">
                <motion.p
                  initial={figmaCapture ? false : { opacity: 0, y: 16 }}
                  animate={contactInView ? { opacity: 1, y: 0 } : {}}
                  transition={{
                    duration: figmaCapture ? 0 : 1,
                    delay: figmaCapture ? 0 : 0.28,
                    ease: EASE_OUT_EXPO,
                  }}
                  className={cn(
                    editorialNavType,
                    editorialTypeBox,
                    "inline-block w-fit bg-foreground text-background",
                  )}
                >
                  {t("contact.elsewhere")}
                </motion.p>

                <nav
                  aria-label={t("contact.socialNav")}
                  className="grid grid-cols-2 gap-[var(--contact-gap-xs)] lg:grid-cols-4 lg:gap-x-6"
                >
                  {contactSocials.map(({ href, label }, i) => (
                    <motion.a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      initial={figmaCapture ? false : { opacity: 0, y: 16 }}
                      animate={contactInView ? { opacity: 1, y: 0 } : {}}
                      transition={{
                        duration: figmaCapture ? 0 : 1,
                        delay: figmaCapture ? 0 : 0.32 + i * 0.04,
                        ease: EASE_OUT_EXPO,
                      }}
                      className={editorialNavPrimary(
                        cn(
                          editorialRail,
                          "glyph-center group justify-between py-3 lg:py-[0.12em]",
                        ),
                        "type",
                      )}
                    >
                      {label}
                      <ArrowRight
                        className="size-4 shrink-0 opacity-70 transition-opacity duration-300 group-hover:opacity-100 lg:size-3.5"
                        aria-hidden
                      />
                    </motion.a>
                  ))}
                </nav>
              </div>

              <div className="flex min-w-0 flex-col gap-[var(--contact-rail-gap)] lg:col-span-5 lg:col-start-8">
                <motion.div
                  initial={figmaCapture ? false : { opacity: 0, y: 20 }}
                  animate={
                    contactInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }
                  }
                  transition={{
                    duration: figmaCapture ? 0 : 1.05,
                    delay: figmaCapture ? 0 : 0.2,
                    ease: EASE_OUT_EXPO,
                  }}
                  className="min-w-0"
                >
                  <button
                    type="button"
                    onClick={copyEmail}
                    className={editorialNavMuted(contactButtonClass, "comfortable")}
                    title="ivannevares9@gmail.com"
                  >
                    <span className="truncate">ivannevares9@gmail.com</span>
                  </button>
                </motion.div>

                <motion.div
                  initial={figmaCapture ? false : { opacity: 0, y: 20 }}
                  animate={
                    contactInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }
                  }
                  transition={{
                    duration: figmaCapture ? 0 : 1.05,
                    delay: figmaCapture ? 0 : 0.24,
                    ease: EASE_OUT_EXPO,
                  }}
                  className="min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => setIsContactOpen(true)}
                    className={editorialNavPrimary(contactButtonClass, "comfortable")}
                  >
                    {isEn ? "Send a message" : "Enviar mensaje"}
                  </button>
                </motion.div>
              </div>
            </div>
          </div>

        </motion.div>
      </footer>

      {contactModalLoaded ? (
        <ContactFormModal
          isOpen={isContactOpen}
          onClose={() => setIsContactOpen(false)}
        />
      ) : null}
      <Toast
        message={toastMessage || t("contact.mailCopied")}
        isVisible={showToast}
      />
    </div>
  );
}
