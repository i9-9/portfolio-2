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

  const fieldLabel =
    "block font-helveticaNowTextRegular text-type-micro normal-case tracking-normal text-muted-foreground";
  const fieldBase =
    "w-full rounded-none border-0 border-b bg-transparent px-0 py-2 font-helveticaNowTextRegular text-type-body leading-snug text-foreground shadow-none outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0 disabled:opacity-60";
  const fieldBorder = (err?: string) =>
    err ? "border-b-red-600" : "border-b-border focus-visible:border-b-foreground";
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
            className="grid-container min-h-full !grid-cols-1 content-start gap-y-10 pb-16 pt-[calc(var(--space-4)+var(--space-2))] lg:!grid-cols-12"
          >
            {/* Top row — same rhythm as the nav: meta over action */}
            <div className="lg:col-span-9">
              <div>
                <p className="font-helveticaNowTextRegular text-[length:calc(var(--type-micro)*0.9)] normal-case leading-[1.5] text-muted-foreground">
                  Portfolio 2026
                </p>
                <DialogPrimitive.Title className="font-helveticaNowDisplayBold text-type-0 normal-case leading-tight tracking-[-0.01em] text-foreground">
                  {t("form.title")}
                </DialogPrimitive.Title>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className={cn(navText, "absolute right-[var(--layout-gutter)] top-[calc(var(--space-4)+var(--space-2)+1.1em)] justify-self-start lg:static lg:col-span-3 lg:col-start-10 lg:row-start-1 lg:mt-[1.1em]")}
              aria-label="Close"
            >
              {t("form.close")}
            </button>

            {/* Intro — column 4 */}
            <p className="font-helveticaNowTextRegular text-type-body leading-relaxed text-muted-foreground lg:col-span-5 lg:col-start-4">
              {t("form.subtitle")}
            </p>

            <form
              onSubmit={handleSubmit}
              noValidate
              className="flex flex-col gap-8 lg:col-span-5 lg:col-start-4"
            >
              <div className="space-y-1">
                <Label htmlFor="name" className={fieldLabel}>
                  {t("form.name")}
                </Label>
                <Input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                  className={cn(fieldBase, "h-auto", fieldBorder(errors.name))}
                  disabled={isSubmitting}
                  autoComplete="name"
                />
                {errors.name ? <p className={errorText}>{errors.name}</p> : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="email" className={fieldLabel}>
                  {t("form.email")}
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  className={cn(fieldBase, "h-auto", fieldBorder(errors.email))}
                  disabled={isSubmitting}
                  autoComplete="email"
                />
                {errors.email ? <p className={errorText}>{errors.email}</p> : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="message" className={fieldLabel}>
                  {t("form.message")}
                </Label>
                <Textarea
                  id="message"
                  value={formData.message}
                  onChange={(e) => handleInputChange("message", e.target.value)}
                  rows={5}
                  className={cn(fieldBase, "min-h-[7.5rem] resize-none", fieldBorder(errors.message))}
                  disabled={isSubmitting}
                />
                {errors.message ? <p className={errorText}>{errors.message}</p> : null}
              </div>

              <div className="flex items-baseline gap-6">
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
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
