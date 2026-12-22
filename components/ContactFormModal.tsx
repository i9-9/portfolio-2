"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Dialog, DialogPortal, DialogOverlay } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { EASE_OUT_EXPO } from "@/lib/motion/easing";
import { cn } from "@/lib/utils";
import {
  NAV_BLEED,
  NAV_ITEM_CELL,
  NAV_ITEM_TYPE,
  NAV_META_CELL,
  useBuenosAiresClock,
} from "@/components/NavBar";

const DIRECT_LINKS = [
  { label: "Email", value: "ivannevares9@gmail.com", href: "mailto:ivannevares9@gmail.com" },
  { label: "LinkedIn", value: "ivan-nevares", href: "https://www.linkedin.com/in/ivan-nevares" },
  { label: "Behance", value: "ivan_nevares", href: "https://www.behance.net/ivan_nevares" },
  { label: "Dribbble", value: "i9i9", href: "https://dribbble.com/i9i9" },
];

interface ContactFormModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface FormData {
  name: string;
  email: string;
  message: string;
}

interface FormErrors {
  name?: string;
  email?: string;
  message?: string;
}

export function ContactFormModal({ isOpen, onClose }: ContactFormModalProps) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const time = useBuenosAiresClock();
  const formRef = useRef<HTMLFormElement>(null);
  const [formData, setFormData] = useState<FormData>({
    name: "",
    email: "",
    message: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<"idle" | "success" | "error">("idle");

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = t('form.required');
    }

    if (!formData.email.trim()) {
      newErrors.email = t('form.required');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = t('form.invalidEmail');
    }

    if (!formData.message.trim()) {
      newErrors.message = t('form.required');
    }

    setErrors(newErrors);
    const firstInvalid = Object.keys(newErrors)[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus();
    }
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;

    setIsSubmitting(true);
    setSubmitStatus("idle");

    try {
      const response = await fetch('/api/submit-form', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        setSubmitStatus("success");
        setFormData({ name: "", email: "", message: "" });
        setTimeout(() => {
          onClose();
          setSubmitStatus("idle");
        }, 2000);
      } else {
        setSubmitStatus("error");
      }
    } catch {
      setSubmitStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  /**
   * Desktop rows sit on the nav's column lines: number + label on column 4,
   * value on column 7. Form and links share one row height, so their hairlines
   * run level across the page (the message takes two rows).
   */
  const rowHeight = "lg:h-[var(--contact-row)]";
  const row =
    "grid grid-cols-[2.5rem_5.5rem_minmax(0,1fr)] content-start items-baseline gap-x-2 border-b py-3 transition-colors lg:grid-cols-[3rem_minmax(0,1fr)_calc((100%-var(--layout-gap))/2)] lg:gap-x-0";
  const rowBorder = (err?: string) =>
    err ? "border-red-600" : "border-border/70 focus-within:border-foreground";
  const micro = "font-helveticaNowTextRegular text-type-micro normal-case text-muted-foreground";
  const sectionHead = cn(
    micro,
    "flex items-baseline justify-between border-b border-foreground/80 pb-2",
  );
  const fieldLabel =
    "font-helveticaNowDisplayBold text-type-0 normal-case leading-snug tracking-[-0.01em] text-foreground";
  const fieldBase =
    "h-auto w-full rounded-none border-0 bg-transparent p-0 font-helveticaNowTextRegular text-type-body leading-snug text-foreground shadow-none outline-none focus-visible:ring-0 focus-visible:ring-offset-0 disabled:opacity-60";
  const errorText = "font-helveticaNowTextRegular text-type-micro normal-case text-red-600";
  const underline =
    "underline decoration-transparent decoration-1 underline-offset-[0.28em] transition-[text-decoration-color] duration-200 hover:decoration-foreground focus-visible:decoration-foreground";
  const navText = cn(
    "font-helveticaNowDisplayBold text-type-0 tracking-[-0.01em] text-foreground outline-none",
    underline,
  );
  const navItem = cn(NAV_ITEM_TYPE, NAV_BLEED, "text-foreground", underline);

  const fields = [
    { id: "name", type: "text", autoComplete: "name" },
    { id: "email", type: "email", autoComplete: "email" },
    { id: "message" },
  ] as const;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPortal>
        <DialogOverlay className="z-[110] bg-background duration-300 ease-out-expo" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            // Start on the first field; on touch, don't raise the keyboard.
            e.preventDefault();
            if (window.matchMedia("(pointer: fine)").matches) {
              formRef.current?.querySelector<HTMLElement>("#name")?.focus();
            } else {
              (e.currentTarget as HTMLElement | null)?.focus();
            }
          }}
          className={cn(
            "fixed inset-0 z-[110] flex h-[100dvh] w-full flex-col overflow-y-auto bg-background outline-none",
            "duration-300 ease-out-expo",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            "motion-reduce:animate-none motion-reduce:transition-none",
          )}
        >
          {/* Same bar as the site nav, cell by cell; Close takes the language slot */}
          <div className="nav-shell sticky top-0 z-10 shrink-0 bg-background">
            <div className="nav-bar-desktop">
              <p className={NAV_META_CELL}>{t("nav.meta.profile")}</p>
              <p className={NAV_META_CELL}>{t("nav.meta.operation")}</p>
              <p className={NAV_META_CELL}>
                {t("nav.meta.time")}: {time ?? "--:--"} (ART)
              </p>
              <div className={NAV_ITEM_CELL}>
                <button type="button" onClick={onClose} className={navItem}>
                  Ivan Nevares
                </button>
              </div>
              <div className={NAV_ITEM_CELL}>
                <Link href="/#about" scroll={false} onClick={onClose} className={navItem}>
                  {t("about.title")}
                </Link>
              </div>
              <div className={NAV_ITEM_CELL}>
                <span aria-current="page" className={cn(navItem, "decoration-foreground")}>
                  {t("nav.contact")}
                </span>
              </div>
              <div className={NAV_ITEM_CELL}>
                <button type="button" onClick={onClose} className={navItem}>
                  {t("form.close")}
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-between px-layout lg:hidden">
              <span className="font-helveticaNowDisplayBold text-name-nav leading-none tracking-[-0.02em] text-foreground">
                Ivan Nevares
              </span>
              <button type="button" onClick={onClose} className={cn(navText, "-mr-2 min-h-11 px-2")}>
                {t("form.close")}
              </button>
            </div>
          </div>

          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0.01 : 0.4,
              delay: reduceMotion ? 0 : 0.05,
              ease: EASE_OUT_EXPO,
            }}
            className="grid-container !grid-cols-1 content-start !gap-y-10 pb-16 pt-8 [--contact-row:clamp(4.25rem,11dvh,6.5rem)] lg:!grid-cols-12"
          >
            {/* Columns 1-3: title, same role as the Information title */}
            <DialogPrimitive.Title className="font-helveticaNowDisplayBold text-name-nav normal-case leading-none tracking-[-0.02em] text-foreground lg:col-span-3">
              {t("form.title")}
            </DialogPrimitive.Title>

            {/* Columns 4-9: message */}
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              noValidate
              className="lg:col-span-6 lg:col-start-4"
            >
              <div className={sectionHead}>
                <span>{t("form.subtitle")}</span>
                <span>{String(fields.length).padStart(2, "0")}</span>
              </div>
              {fields.map((field, i) => {
                const { id } = field;
                const error = errors[id];
                const shared = {
                  id,
                  value: formData[id],
                  disabled: isSubmitting,
                  "aria-required": true,
                  "aria-invalid": Boolean(error),
                  "aria-describedby": error ? `${id}-error` : undefined,
                };
                return (
                  <div
                    key={id}
                    className={cn(
                      row,
                      id === "message" ? "lg:h-[calc(var(--contact-row)*2)]" : rowHeight,
                      rowBorder(error),
                    )}
                  >
                    <span className={cn(micro, "tabular-nums")} aria-hidden>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <Label htmlFor={id} className={fieldLabel}>
                      {t(`form.${id}`)}
                    </Label>
                    {field.id === "message" ? (
                      <Textarea
                        {...shared}
                        onChange={(e) => handleInputChange(id, e.target.value)}
                        className={cn(
                          fieldBase,
                          "h-[7.5rem] min-h-0 resize-none lg:h-[calc(var(--contact-row)*2-3.25rem)]",
                        )}
                      />
                    ) : (
                      <Input
                        {...shared}
                        type={field.type}
                        autoComplete={field.autoComplete}
                        onChange={(e) => handleInputChange(id, e.target.value)}
                        className={fieldBase}
                      />
                    )}
                    {error ? (
                      <p id={`${id}-error`} className={cn(errorText, "col-start-3 pt-1")}>
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              })}

              <div className="flex items-baseline justify-between gap-6 pt-4 lg:grid lg:grid-cols-2 lg:gap-[var(--layout-gap)]">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={cn(navText, "min-h-11 text-left disabled:opacity-60 lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:justify-self-start")}
                >
                  {isSubmitting ? t("form.sending") : `${t("form.send")} \u2192`}
                </button>
                <div aria-live="polite" className="lg:col-start-1 lg:row-start-1">
                  <AnimatePresence mode="wait">
                    {submitStatus !== "idle" ? (
                      <motion.p
                        key={submitStatus}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={cn(errorText, submitStatus === "success" && "text-foreground")}
                      >
                        {t(`form.${submitStatus}`)}
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                </div>
              </div>
            </form>

            {/* Columns 10-12: direct contact */}
            <div className="lg:col-span-3 lg:col-start-10">
              <div className={sectionHead}>
                <span>{t("form.direct")}</span>
                <span>{String(DIRECT_LINKS.length).padStart(2, "0")}</span>
              </div>
              <ul>
                {DIRECT_LINKS.map(({ label, value, href }) => (
                  <li key={label} className={cn("border-b border-border/70 transition-colors focus-within:border-foreground hover:border-foreground", rowHeight)}>
                    <a
                      href={href}
                      {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="grid h-full grid-cols-[8rem_minmax(0,1fr)_auto] content-start items-baseline gap-x-2 py-3 outline-none lg:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <span className={fieldLabel}>{label}</span>
                      <span className={cn(micro, "truncate lg:order-3 lg:col-span-2")}>{value}</span>
                      <span className={micro} aria-hidden>{"\u2192"}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
