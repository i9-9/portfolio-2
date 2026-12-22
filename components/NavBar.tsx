"use client";

import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  Suspense,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  motion,
  useReducedMotion,
} from 'framer-motion';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { useSplashHandoff } from '@/lib/splash/SplashHandoffContext';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/custom-sheet';
import { HamburgerMenu } from './ui/hamburger-menu';
import { cn } from '@/lib/utils';
import { editorialNavType } from '@/lib/editorial-cta';
import { EASE_OUT_EXPO, MOBILE_MENU_CONTENT_DELAY, MOBILE_MENU_PANEL_CLOSE_DURATION } from '@/lib/motion/easing';
import {
  ClipRevealItem,
  clipRevealShellVariants,
  mobileMenuContainerVariants,
  mobileMenuItemVariants,
  MOBILE_MENU_ITEM_STAGGER,
  SplashClipReveal,
} from '@/lib/motion/clip-reveal';

/** CV link temporarily hidden from navbar */
const NAV_SHOW_CV = false;

const NAV_LINE_DURATION = MOBILE_MENU_PANEL_CLOSE_DURATION;

/** Shared invert box — name on landing, Volver on case-study hero. */
const NAV_NAME_BOX =
  "optical-edge-start glyph-center inline-block px-[0.15em] py-[0.12em] text-foreground text-name-nav underline decoration-transparent decoration-1 underline-offset-[0.28em] hover:decoration-foreground transition-[text-decoration-color] duration-200 tracking-[-0.02em] font-helveticaNowDisplayBold truncate";

function readPageScrollY() {
  if (typeof window === "undefined") return 0;
  const scrollingElement = document.scrollingElement;
  return (
    document.body.scrollTop ||
    scrollingElement?.scrollTop ||
    window.scrollY ||
    document.documentElement.scrollTop ||
    0
  );
}

function scrollPageToTop() {
  document.body.scrollTop = 0;
  if (document.scrollingElement) {
    document.scrollingElement.scrollTop = 0;
  }
  window.scrollTo(0, 0);
}

/** On the landing the contact form is a modal; elsewhere /#contact soft-navs home and opens it. */
function useOpenContact() {
  const pathname = usePathname();
  return (e: React.MouseEvent, after?: () => void) => {
    after?.();
    if (pathname === "/") {
      e.preventDefault();
      window.dispatchEvent(new Event("landing:open-contact"));
    }
  };
}

function NavNameLink({ href }: { href: string }) {
  return (
    <a href={href} className={NAV_NAME_BOX}>
      Ivan Nevares
    </a>
  );
}

function NavBackLink() {
  const { t } = useLanguage();
  return (
    <Link
      href="/#work"
      scroll={false}
      aria-label={t("caseStudy.back")}
      className={NAV_NAME_BOX}
    >
      {t("caseStudy.backShort")}
    </Link>
  );
}

/** Shared shell — divider lives in `.nav-shell` CSS, not Tailwind border classes */
const NAV_SHELL_BASE = "fixed top-0 left-0 right-0 z-[100] nav-shell";
const NAV_SHELL_CLASS = cn(NAV_SHELL_BASE, "bg-background");
const MOBILE_MENU_INVERTED = "text-foreground";

const navLabel = cn(
  editorialNavType,
  "glyph-center transition-colors duration-300 whitespace-nowrap",
);

const navInteractiveFocus =
  "outline-none focus:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [-webkit-tap-highlight-color:transparent]";

function navLinkClass(active: boolean, isMobile = false) {
  return cn(
    navLabel,
    navInteractiveFocus,
    isMobile && "flex w-full min-h-[52px] items-center py-3 text-xl",
    active
      ? "text-foreground"
      : "text-muted-foreground hover:text-foreground",
  );
}

type NavEntry = { key: string; node: ReactNode };

/** Mobile language row — En · Es as one control. */
function LanguageToggle({ isMobile = false }: { isMobile?: boolean }) {
  const { language, setLanguage } = useLanguage();

  const shellClass = cn(
    "inline-flex items-center",
    isMobile && "flex w-full min-h-[52px] items-center py-3 text-xl",
  );

  const activeClass = cn(navLabel, "text-foreground", isMobile && "text-xl");
  const inactiveClass = cn(
    navLabel,
    navInteractiveFocus,
    "text-muted-foreground hover:text-foreground transition-colors duration-300",
    isMobile && "min-h-[52px] inline-flex items-center text-xl",
  );

  return (
    <span className={shellClass} role="group" aria-label="Language">
      {language === "en" ? (
        <span aria-current="true" className={activeClass}>
          En
        </span>
      ) : (
        <button type="button" onClick={() => setLanguage("en")} className={inactiveClass}>
          En
        </button>
      )}
      <span className={cn(navLabel, "mx-1.5 text-muted-foreground/35 select-none")} aria-hidden>
        ·
      </span>
      {language === "es" ? (
        <span aria-current="true" className={activeClass}>
          Es
        </span>
      ) : (
        <button type="button" onClick={() => setLanguage("es")} className={inactiveClass}>
          Es
        </button>
      )}
    </span>
  );
}

/** Local clock for the meta row — Buenos Aires, 24h. Rendered after mount (no SSR drift). */
export function useBuenosAiresClock() {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Argentina/Buenos_Aires",
    });
    const tick = () => setTime(fmt.format(new Date()));
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);
  return time;
}

export const NAV_META_CELL =
  "col-span-3 row-start-1 min-w-0 truncate font-helveticaNowTextRegular normal-case leading-[1.5] tracking-normal text-muted-foreground text-[length:var(--type-nav-meta)]";
/** Text sits on the column line; the box padding bleeds outward (never inward). */
export const NAV_BLEED = "-ml-[0.15em]";
export const NAV_ITEM_CELL = "col-span-3 row-start-2 min-w-0 flex items-center";
export const NAV_ITEM_TYPE = cn(
  editorialNavType,
  "!text-[length:var(--type-0)]",
  navInteractiveFocus,
  "glyph-center inline-block px-[0.15em] py-[0.12em] whitespace-nowrap transition-colors duration-200",
);

/**
 * Desktop nav — two rows on the 12-col grid (3 + 3 + 3 + 3): quiet meta row on
 * top, actions below, every cell starting on a column line.
 */
function NavDesktop({
  caseStudyOverHero,
  homeHref,
  splashLive,
  splashActive,
  reducedMotion,
}: {
  caseStudyOverHero: boolean;
  homeHref: string;
  splashLive: boolean;
  splashActive: boolean;
  reducedMotion: boolean | null;
}) {
  const { t } = useLanguage();
  const time = useBuenosAiresClock();
  const openContact = useOpenContact();

  return (
    <div className="nav-bar-desktop">
      <p className={cn(NAV_META_CELL, caseStudyOverHero && "invisible")}>
        {t("nav.meta.profile")}
      </p>
      <p className={cn(NAV_META_CELL, caseStudyOverHero && "invisible")}>
        {t("nav.meta.operation")}
      </p>
      <p className={cn(NAV_META_CELL, caseStudyOverHero && "invisible")}>
        {t("nav.meta.time")}: {time ?? "--:--"} (ART)
      </p>

      <SplashClipReveal
        live={splashLive}
        index={0}
        reduced={reducedMotion}
        active={splashActive}
        className={NAV_ITEM_CELL}
      >
        <div className="flex -ml-[0.095em] items-center text-[length:var(--type-0)] leading-[0] [&_.text-name-nav]:!text-[length:var(--type-0)]">
          {caseStudyOverHero ? <NavBackLink /> : <NavNameLink href={homeHref} />}
        </div>
      </SplashClipReveal>

      <div
        className={cn(NAV_ITEM_CELL, caseStudyOverHero && "invisible pointer-events-none")}
        aria-hidden={caseStudyOverHero}
      >
        <Link
          href="/#about"
          scroll={false}
          className={cn(NAV_ITEM_TYPE, NAV_BLEED, "text-foreground underline decoration-transparent decoration-1 underline-offset-[0.28em] hover:decoration-foreground")}
        >
          {t("about.title")}
        </Link>
      </div>

      <div
        className={cn(NAV_ITEM_CELL, caseStudyOverHero && "invisible pointer-events-none")}
        aria-hidden={caseStudyOverHero}
      >
        <Link
          href="/#contact"
          scroll={false}
          onClick={(e) => openContact(e)}
          className={cn(
            NAV_ITEM_TYPE,
            NAV_BLEED,
            "text-foreground underline decoration-transparent decoration-1 underline-offset-[0.28em] hover:decoration-foreground",
          )}
        >
          {t("nav.contact")}
        </Link>
      </div>

      <LanguageSwitch hidden={caseStudyOverHero} />
    </div>
  );
}

/** En/Es with a single 1px line that slides to the active language. */
function LanguageSwitch({ hidden }: { hidden: boolean }) {
  const { language, setLanguage } = useLanguage();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [line, setLine] = useState<{ left: number; width: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[language];
      if (!el) return;
      // Line spans the glyphs only (not the button's inner padding).
      const cs = getComputedStyle(el);
      const pl = parseFloat(cs.paddingLeft) || 0;
      const pr = parseFloat(cs.paddingRight) || 0;
      const pb = parseFloat(cs.paddingBottom) || 0;
      setLine({
        left: el.offsetLeft + pl,
        width: el.offsetWidth - pl - pr,
        top: el.offsetTop + el.offsetHeight - pb + 3,
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [language]);

  return (
    <div
      className={cn(NAV_ITEM_CELL, hidden && "invisible pointer-events-none")}
      role="group"
      aria-label="Language"
      aria-hidden={hidden}
    >
      <div className="relative inline-flex items-center gap-[0.5em]">
        {(["en", "es"] as const).map((code) => (
          <button
            key={code}
            type="button"
            ref={(el) => {
              refs.current[code] = el;
            }}
            onClick={() => setLanguage(code)}
            aria-pressed={language === code}
            aria-label={code === "en" ? "English" : "Español"}
            className={cn(
              NAV_ITEM_TYPE,
              code === "en" && NAV_BLEED,
              "transition-colors duration-300",
              language === code
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {code === "en" ? "En" : "Es"}
          </button>
        ))}
        {line && (
          <span
            aria-hidden
            className="pointer-events-none absolute h-px bg-foreground motion-reduce:transition-none"
            style={{
              left: line.left,
              top: line.top,
              width: line.width,
              transition:
                "left 420ms cubic-bezier(0.65, 0, 0.35, 1), width 420ms cubic-bezier(0.65, 0, 0.35, 1)",
            }}
          />
        )}
      </div>
    </div>
  );
}

export function NavBar() {
  return (
    <Suspense fallback={<NavBarFallback />}>
      <NavBarInner />
    </Suspense>
  );
}

function NavBarFallback() {
  return <header className={NAV_SHELL_CLASS} aria-hidden />;
}

function NavBarInner() {
  const { language, t } = useLanguage();
  const { handoff: splashHandoff } = useSplashHandoff();
  const reducedMotion = useReducedMotion();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [caseStudyScrollY, setCaseStudyScrollY] = useState(0);
  const [caseStudyHeroH, setCaseStudyHeroH] = useState(0);

  const isCaseStudy = pathname.startsWith("/work/");
  /** Over full-bleed video/hero — Volver box; past it — normal nav. */
  const caseStudyOverHero =
    isCaseStudy && caseStudyScrollY < Math.max(caseStudyHeroH, 1);

  useLayoutEffect(() => {
    if (!isCaseStudy) {
      setCaseStudyScrollY(0);
      setCaseStudyHeroH(0);
      return;
    }
    scrollPageToTop();
    setCaseStudyScrollY(0);
    setCaseStudyHeroH(window.innerHeight);
  }, [isCaseStudy, pathname]);

  useEffect(() => {
    if (!isCaseStudy) {
      setCaseStudyScrollY(0);
      setCaseStudyHeroH(0);
      return;
    }

    let rafId = 0;

    const updateScroll = () => {
      setCaseStudyScrollY(readPageScrollY());
    };

    const updateHeroH = () => {
      setCaseStudyHeroH(window.innerHeight);
    };

    const handleScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateScroll);
    };

    updateScroll();
    updateHeroH();
    document.addEventListener("scroll", handleScroll, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", updateHeroH);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", updateHeroH);
    };
  }, [isCaseStudy, pathname]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname, searchParams]);

  const waitsForSplash = pathname === '/';

  const homeHref = '/';

  const lineVariants = {
    hidden: { scaleX: reducedMotion ? 1 : 0 },
    visible: {
      scaleX: 1,
      transition: {
        duration: reducedMotion ? 0 : NAV_LINE_DURATION,
        ease: EASE_OUT_EXPO,
      },
    },
  };

  const itemShellVariants = clipRevealShellVariants;
  const mobileItemRevealVariants = mobileMenuItemVariants(!!reducedMotion);
  const mobileContainerVariants = mobileMenuContainerVariants(
    reducedMotion ? 0 : MOBILE_MENU_CONTENT_DELAY,
  );

  const splashRevealActive = waitsForSplash;
  const splashRevealLive = !waitsForSplash || splashHandoff;

  const openContact = useOpenContact();

  const NavItems = ({ onMobileClose }: { onMobileClose?: () => void }) => {
    const sectionLink = (id: "about" | "contact", label: string) => (
      <Link
        href={`/#${id}`}
        scroll={false}
        onClick={(e) => {
          if (id === "contact") openContact(e, onMobileClose);
          else onMobileClose?.();
        }}
        className={cn(navLinkClass(false, true), "text-foreground hover:opacity-90")}
      >
        {label}
      </Link>
    );

    const entries: NavEntry[] = [
      { key: 'about', node: sectionLink('about', t('about.title')) },
      { key: 'contact', node: sectionLink('contact', t('nav.contact')) },
      ...(NAV_SHOW_CV
        ? [
            {
              key: 'cv',
              node: (
                <a
                  href={`/CV_Ivan_Nevares_${language.toUpperCase()}.pdf`}
                  download={`CV_Ivan_Nevares_${language.toUpperCase()}.pdf`}
                  className={cn(navLinkClass(false, true), "text-foreground hover:opacity-90")}
                >
                  {t('nav.cv')}
                </a>
              ),
            },
          ]
        : []),
      { key: 'language', node: <LanguageToggle isMobile /> },
    ];

    const mobileChildren: ReactNode[] = [
      <motion.div
        key="menu-line-top"
        className="h-px w-full origin-left bg-border"
        variants={lineVariants}
        aria-hidden
      />,
    ];

    entries.forEach((entry) => {
      mobileChildren.push(
        <ClipRevealItem
          key={entry.key}
          role="listitem"
          shellVariants={itemShellVariants}
          revealVariants={mobileItemRevealVariants}
        >
          {entry.node}
        </ClipRevealItem>,
      );
    });

    return (
      <motion.div
        role="list"
        className="flex flex-col gap-1 pt-8 optical-edge-start"
        variants={mobileContainerVariants}
        initial="hidden"
        animate={isMobileMenuOpen ? "visible" : "hidden"}
      >
        {mobileChildren}
      </motion.div>
    );
  };

  const mobileEntryCount = 3 + (NAV_SHOW_CV ? 1 : 0);
  const mobileFooterStartDelay = reducedMotion
    ? 0
    : MOBILE_MENU_CONTENT_DELAY +
      (1 + mobileEntryCount) * MOBILE_MENU_ITEM_STAGGER;

  const footerContainerVariants = mobileMenuContainerVariants(mobileFooterStartDelay);

  return (
    <>
      <motion.header
        className={cn(
          NAV_SHELL_BASE,
          isCaseStudy
            ? "transition-[background-color,box-shadow,backdrop-filter] duration-300 ease-in-out-smooth"
            : cn(
                "transition-[background-color,box-shadow,backdrop-filter] duration-300 ease-in-out-smooth",
                "max-lg:transition-[background-color,box-shadow,backdrop-filter,transform] max-lg:ease-mobile-menu",
              ),
          isMobileMenuOpen
            ? cn(
                "z-[110] bg-background pointer-events-auto max-lg:duration-mobile-menu-open",
                MOBILE_MENU_INVERTED,
              )
            : cn(
                "bg-background max-lg:duration-mobile-menu-close",
                caseStudyOverHero &&
                  "bg-transparent backdrop-blur-none [box-shadow:none]",
              ),
        )}
      >
        <div className="nav-bar-inner lg:hidden">
          <SplashClipReveal
            live={splashRevealLive}
            index={0}
            reduced={reducedMotion}
            active={splashRevealActive}
            className="col-span-6 lg:col-span-3 flex items-center lg:items-start"
          >
            {caseStudyOverHero ? (
              <NavBackLink />
            ) : (
              <NavNameLink href={homeHref} />
            )}
          </SplashClipReveal>

          <nav
            className={cn(
              "col-span-6 col-start-7 lg:col-span-3 lg:col-start-10 flex justify-end lg:justify-start items-center min-w-0",
              caseStudyOverHero && !isMobileMenuOpen && "invisible pointer-events-none",
            )}
            aria-label={t('nav.mobileMenuTitle')}
            aria-hidden={caseStudyOverHero && !isMobileMenuOpen}
          >
            <div className="lg:hidden flex items-center">
              <SplashClipReveal
                live={splashRevealLive}
                index={1}
                reduced={reducedMotion}
                active={splashRevealActive}
                className="flex items-center"
              >
                <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
                  <button
                    type="button"
                    data-cursor="menu"
                    onClick={() => setIsMobileMenuOpen((open) => !open)}
                    className={cn(
                      "relative flex items-center justify-center size-11 -mr-2",
                      "![cursor:none]",
                      "outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]",
                    )}
                    aria-label={t('nav.mobileMenuTitle')}
                    aria-expanded={isMobileMenuOpen}
                  >
                    <HamburgerMenu isOpen={isMobileMenuOpen} />
                  </button>
                  <SheetContent
                    motion="clip"
                    className={cn(
                      MOBILE_MENU_INVERTED,
                      "inset-x-0 top-[var(--nav-height)] h-[calc(100dvh-var(--nav-height))] w-full sm:max-w-none bg-background p-0 z-[90]",
                    )}
                    overlayClassName={cn(
                      MOBILE_MENU_INVERTED,
                      "inset-x-0 top-[var(--nav-height)] bottom-0 bg-background",
                    )}
                    side="top"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <SheetTitle className="sr-only">{t('nav.mobileMenuTitle')}</SheetTitle>
                    <div className="flex h-full flex-col">
                      <div className="grid-container flex-1 pt-10 pb-6">
                        <div className="col-span-12">
                          <NavItems
                            onMobileClose={() => setIsMobileMenuOpen(false)}
                          />
                        </div>
                      </div>

                      <motion.div
                        className="grid-container relative py-6 text-type-micro font-helveticaNowTextRegular normal-case tracking-normal text-muted-foreground"
                        variants={footerContainerVariants}
                        initial="hidden"
                        animate={isMobileMenuOpen ? "visible" : "hidden"}
                      >
                        <motion.div
                          className="absolute inset-x-0 top-0 h-px origin-left bg-border"
                          variants={lineVariants}
                          aria-hidden
                        />
                        <ClipRevealItem
                          className="col-span-6"
                          shellVariants={itemShellVariants}
                          revealVariants={mobileItemRevealVariants}
                        >
                          <span>Buenos Aires · AR</span>
                        </ClipRevealItem>
                        <ClipRevealItem
                          className="col-span-6"
                          shellVariants={itemShellVariants}
                          revealVariants={mobileItemRevealVariants}
                        >
                          <span className="block text-right tabular-nums">
                            {t('contact.stamp')}
                          </span>
                        </ClipRevealItem>
                      </motion.div>
                    </div>
                  </SheetContent>
                </Sheet>
              </SplashClipReveal>
            </div>
          </nav>
        </div>

        <NavDesktop
          caseStudyOverHero={caseStudyOverHero}
          homeHref={homeHref}
          splashLive={splashRevealLive}
          splashActive={splashRevealActive}
          reducedMotion={reducedMotion}
        />
      </motion.header>
    </>
  );
}
