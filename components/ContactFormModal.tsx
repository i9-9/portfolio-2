"use client";

import { useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Dialog, DialogPortal, DialogOverlay } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { EASE_OUT_EXPO } from "@/lib/motion/easing";
import { cn } from "@/lib/utils";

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

  /** Same row grid as the home archive index: number, label, value. */
  const row =
    "grid grid-cols-[2.5rem_5.5rem_minmax(0,1fr)] items-baseline gap-x-2 border-b py-3 transition-colors";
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
    "w-full rounded-none border-0 bg-transparent p-0 font-helveticaNowTextRegular text-type-body leading-snug text-foreground shadow-none outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0 disabled:opacity-60";
  const errorText = "font-helveticaNowTextRegular text-type-micro normal-case text-red-600";
  const navText =
    "font-helveticaNowDisplayBold text-type-0 tracking-[-0.01em] text-foreground underline decoration-transparent decoration-1 underline-offset-[0.28em] transition-[text-decoration-color] duration-200 hover:decoration-foreground focus-visible:decoration-foreground outline-none";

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
          className={cn(
            "fixed inset-0 z-[110] flex h-[100dvh] w-full flex-col overflow-y-auto bg-background",
            "duration-300 ease-out-expo",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            "motion-reduce:animate-none motion-reduce:transition-none",
          )}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0.01 : 0.4,
              delay: reduceMotion ? 0 : 0.05,
              ease: EASE_OUT_EXPO,
            }}
            className="grid-container min-h-full !grid-cols-1 content-start gap-y-10 pb-16 lg:!grid-cols-12 lg:gap-y-16"
          >
            {/* Top row: same height and hairline as the nav */}
            <div className="-mx-[var(--layout-gutter)] flex h-[var(--nav-height)] items-center justify-between border-b border-border/70 px-layout lg:col-span-12">
              <span className="font-helveticaNowDisplayBold text-[length:var(--type-name-nav)] leading-none tracking-[-0.02em] text-foreground">
                Ivan Nevares
              </span>
              <button type="button" onClick={onClose} className={navText}>
                {t("form.close")}
              </button>
            </div>

            {/* Columns 1-3: title */}
            <DialogPrimitive.Title className="font-helveticaNowDisplayBold text-[length:var(--type-2)] normal-case leading-none tracking-[-0.02em] text-foreground lg:col-span-3">
              {t("form.title")}
            </DialogPrimitive.Title>

            {/* Columns 4-9: message */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="lg:col-span-6 lg:col-start-4"
            >
              <div className={sectionHead}>
                <span>{t("form.subtitle")}</span>
                <span>03</span>
              </div>
              <div className={cn(row, rowBorder(errors.name))}>
                <span className={cn(micro, "tabular-nums")}>01</span>
                <Label htmlFor="name" className={fieldLabel}>
                  {t("form.name")}
                </Label>
                <Input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                  className={cn(fieldBase, "h-auto")}
                  disabled={isSubmitting}
                  autoComplete="name"
                />
                {errors.name ? <p className={cn(errorText, "col-start-3 pt-1")}>{errors.name}</p> : null}
              </div>

              <div className={cn(row, rowBorder(errors.email))}>
                <span className={cn(micro, "tabular-nums")}>02</span>
                <Label htmlFor="email" className={fieldLabel}>
                  {t("form.email")}
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  className={cn(fieldBase, "h-auto")}
                  disabled={isSubmitting}
                  autoComplete="email"
                />
                {errors.email ? <p className={cn(errorText, "col-start-3 pt-1")}>{errors.email}</p> : null}
              </div>

              <div className={cn(row, rowBorder(errors.message))}>
                <span className={cn(micro, "tabular-nums")}>03</span>
                <Label htmlFor="message" className={fieldLabel}>
                  {t("form.message")}
                </Label>
                <Textarea
                  id="message"
                  value={formData.message}
                  onChange={(e) => handleInputChange("message", e.target.value)}
                  rows={5}
                  className={cn(fieldBase, "min-h-[7.5rem] resize-none")}
                  disabled={isSubmitting}
                />
                {errors.message ? <p className={cn(errorText, "col-start-3 pt-1")}>{errors.message}</p> : null}
              </div>

              <div className="flex items-baseline justify-between gap-6 pt-4">
                <button type="submit" disabled={isSubmitting} className={cn(navText, "disabled:opacity-60")}>
                  {isSubmitting ? t("form.sending") : `${t("form.send")} \u2192`}
                </button>
                <AnimatePresence mode="wait">
                  {submitStatus === "success" ? (
                    <motion.p
                      key="ok"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="font-helveticaNowTextRegular text-type-micro normal-case text-foreground"
                    >
                      {t("form.success")}
                    </motion.p>
                  ) : null}
                  {submitStatus === "error" ? (
                    <motion.p
                      key="err"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className={errorText}
                    >
                      {t("form.error")}
                    </motion.p>
                  ) : null}
                </AnimatePresence>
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
                  <li key={label} className="border-b border-border/70">
                    <a
                      href={href}
                      {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="grid grid-cols-[8.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 py-3 outline-none focus-visible:ring-1 focus-visible:ring-ring lg:grid-cols-[minmax(0,1fr)_auto]"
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
