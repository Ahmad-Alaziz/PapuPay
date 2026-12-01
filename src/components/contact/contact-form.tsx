"use client";

import { useId, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { CheckCircle2, Loader2, Send, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { contactLimits, honeypotField, type ContactResponse } from "@/lib/contact";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

type Copy = Dictionary["contact"]["form"];
type FieldName = "name" | "email" | "message";
type Status = "idle" | "sending" | "success" | "error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (
  values: Record<FieldName, string>,
  copy: Copy,
): Partial<Record<FieldName, string>> => {
  const errors: Partial<Record<FieldName, string>> = {};
  if (values.name.length > contactLimits.name) errors.name = copy.errors.tooLong;
  if (!EMAIL_PATTERN.test(values.email) || values.email.length > contactLimits.email) {
    errors.email = copy.errors.email;
  }
  if (values.message.length < contactLimits.messageMin) errors.message = copy.errors.message;
  else if (values.message.length > contactLimits.messageMax) errors.message = copy.errors.tooLong;
  return errors;
};

const inputClass =
  "h-12 rounded-2xl border-input bg-white px-4 text-base text-leaf focus-visible:border-leaf focus-visible:ring-leaf/25 md:text-base";

export interface ContactFormProps {
  copy: Copy;
  locale: Locale;
}

export const ContactForm = ({ copy, locale }: ContactFormProps) => {
  const id = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [serverError, setServerError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = {
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      message: String(data.get("message") ?? "").trim(),
    };

    const nextErrors = validate(values, copy);
    setErrors(nextErrors);
    setServerError(null);
    const firstInvalid = (["name", "email", "message"] as const).find((field) => nextErrors[field]);
    if (firstInvalid) {
      form.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          locale,
          [honeypotField]: String(data.get(honeypotField) ?? ""),
        }),
      });
      const result = (await response.json().catch(() => null)) as ContactResponse | null;

      if (response.ok && result?.ok) {
        setStatus("success");
        form.reset();
        return;
      }
      const code = result && !result.ok ? result.error : "server";
      setServerError(code === "rate_limited" ? copy.errors.rateLimited : copy.errors.server);
      setStatus("error");
    } catch {
      setServerError(copy.errors.server);
      setStatus("error");
    }
  };

  const fieldProps = (field: FieldName) => ({
    id: `${id}-${field}`,
    name: field,
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined,
    onChange: () => errors[field] && setErrors((current) => ({ ...current, [field]: undefined })),
  });

  const fieldError = (field: FieldName) => (
    <FieldError id={`${id}-${field}-error`} className="font-semibold">
      {errors[field]}
    </FieldError>
  );

  const sending = status === "sending";

  return (
    <form noValidate onSubmit={handleSubmit} aria-busy={sending}>
      <FieldGroup className="gap-5">
        <Field data-invalid={Boolean(errors.name) || undefined}>
          <FieldLabel htmlFor={`${id}-name`} className="text-sm font-bold text-leaf">
            {copy.name} <span className="font-medium text-muted-foreground">({copy.optional})</span>
          </FieldLabel>
          <Input
            {...fieldProps("name")}
            autoComplete="name"
            maxLength={contactLimits.name}
            placeholder={copy.namePlaceholder}
            className={inputClass}
          />
          {fieldError("name")}
        </Field>

        <Field data-invalid={Boolean(errors.email) || undefined}>
          <FieldLabel htmlFor={`${id}-email`} className="text-sm font-bold text-leaf">
            {copy.email}{" "}
            <span className="font-medium text-muted-foreground">({copy.required})</span>
          </FieldLabel>
          <Input
            {...fieldProps("email")}
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            maxLength={contactLimits.email}
            placeholder={copy.emailPlaceholder}
            className={inputClass}
          />
          {fieldError("email")}
        </Field>

        <Field data-invalid={Boolean(errors.message) || undefined}>
          <FieldLabel htmlFor={`${id}-message`} className="text-sm font-bold text-leaf">
            {copy.message}{" "}
            <span className="font-medium text-muted-foreground">({copy.required})</span>
          </FieldLabel>
          <Textarea
            {...fieldProps("message")}
            required
            rows={5}
            maxLength={contactLimits.messageMax}
            placeholder={copy.messagePlaceholder}
            className={`${inputClass} h-auto min-h-36 py-3`}
          />
          {fieldError("message")}
        </Field>

        {/* Honeypot: hidden from people and assistive tech, tempting for bots. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor={`${id}-hp`}>{copy.honeypot}</label>
          <input
            id={`${id}-hp`}
            type="text"
            name={honeypotField}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>
      </FieldGroup>

      <Button type="submit" size="xl" disabled={sending} className="mt-6 w-full sm:w-auto">
        {sending ? (
          <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />
        ) : (
          <Send data-icon="inline-start" aria-hidden="true" />
        )}
        {sending ? copy.sending : copy.submit}
      </Button>

      <div role="status" aria-live="polite" className="mt-5">
        <AnimatePresence mode="wait">
          {status === "success" ? (
            <m.div
              key="success"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <Alert role="none" className="rounded-2xl border-transparent bg-lime p-4 text-leaf">
                <CheckCircle2 className="size-5" aria-hidden="true" />
                <AlertDescription className="font-semibold text-leaf">
                  {copy.success}
                </AlertDescription>
              </Alert>
            </m.div>
          ) : null}
          {status === "error" && serverError ? (
            <m.div
              key="error"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <Alert
                role="none"
                variant="destructive"
                className="rounded-2xl border-transparent bg-[#fde4e1] p-4"
              >
                <TriangleAlert className="size-5" aria-hidden="true" />
                <AlertDescription className="font-semibold">{serverError}</AlertDescription>
              </Alert>
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>
    </form>
  );
};
