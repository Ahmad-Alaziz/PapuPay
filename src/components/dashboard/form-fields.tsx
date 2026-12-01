"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** PapuPay's field look, applied on top of the shadcn primitives. */
export const fieldInputClass =
  "h-12 rounded-2xl border-border bg-white/70 px-4 text-base shadow-none md:text-base focus-visible:border-leaf focus-visible:ring-3 focus-visible:ring-leaf/20 aria-invalid:border-destructive aria-invalid:ring-destructive/15";

export interface FieldMessageProps {
  id: string;
  message?: string;
}

/** The error under a field, sliding in and out instead of jumping the layout. */
export const FieldMessage = ({ id, message }: FieldMessageProps) => {
  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.p
          key={message}
          id={id}
          role="alert"
          initial={{ opacity: 0, height: 0, y: -4 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={{ opacity: 0, height: 0, y: -4 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="overflow-hidden text-sm font-medium text-destructive"
        >
          {message}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
};

type Messages = Record<string, string>;

/** Looks up an error code ("name", "map"…) in the form's localized messages. */
export const messageFor = (code: string | undefined, messages: Messages, fallback?: string) => {
  if (!code) return undefined;
  return Object.hasOwn(messages, code) ? messages[code] : (fallback ?? messages.invalid ?? code);
};

interface TextFieldProps<T extends FieldValues> extends Omit<
  ComponentProps<"input">,
  "name" | "defaultValue" | "value" | "onChange" | "onBlur"
> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  description?: string;
  messages: Messages;
  className?: string;
}

/** A text input wired to react-hook-form, with its hint and error underneath. */
export const TextField = <T extends FieldValues>({
  control,
  name,
  label,
  description,
  messages,
  className,
  ...input
}: TextFieldProps<T>) => {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const id = `field-${name.replaceAll(".", "-")}`;
        const error = messageFor(fieldState.error?.message, messages);
        return (
          <Field data-invalid={Boolean(error)} className={cn("gap-2", className)}>
            <FieldLabel htmlFor={id} className="text-sm font-semibold text-leaf">
              {label}
            </FieldLabel>
            <Input
              id={id}
              aria-invalid={Boolean(error)}
              aria-describedby={
                [description && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") ||
                undefined
              }
              className={fieldInputClass}
              {...input}
              {...field}
              value={field.value ?? ""}
            />
            {description ? (
              <FieldDescription id={`${id}-hint`} className="text-sm leading-relaxed">
                {description}
              </FieldDescription>
            ) : null}
            <FieldMessage id={`${id}-error`} message={error} />
          </Field>
        );
      }}
    />
  );
};

export interface SelectFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  options: { value: string; label: string }[];
  className?: string;
}

/** A select (shadcn/Radix) wired to react-hook-form. */
export const SelectField = <T extends FieldValues>({
  control,
  name,
  label,
  options,
  className,
}: SelectFieldProps<T>) => {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const id = `field-${name.replaceAll(".", "-")}`;
        return (
          <Field className={cn("gap-2", className)}>
            <FieldLabel htmlFor={id} className="text-sm font-semibold text-leaf">
              {label}
            </FieldLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id={id}
                className={cn(fieldInputClass, "w-full data-[size=default]:h-12")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        );
      }}
    />
  );
};

/** A submit button that shows progress and can't be pressed twice while waiting. */
export const SubmitButton = ({
  pending,
  children,
  className,
  ...props
}: { pending: boolean; children: ReactNode } & ComponentProps<typeof Button>) => {
  // Spread first: a caller's disabled={false} must not cancel "disabled while pending".
  return (
    <Button
      type="submit"
      size="lg"
      variant="primary"
      {...props}
      disabled={pending || props.disabled}
      aria-busy={pending}
      className={className}
    >
      {pending ? (
        <LoaderCircle data-icon="inline-start" aria-hidden="true" className="animate-spin" />
      ) : null}
      {children}
    </Button>
  );
};

export interface FormSubmitProps {
  children: ReactNode;
  className?: string;
}

/** For server-action forms (sign-in, invitations): spinner and disabled while the form is sending. */
export const FormSubmit = ({ children, className }: FormSubmitProps) => {
  const { pending } = useFormStatus();
  return (
    <SubmitButton pending={pending} className={className}>
      {children}
    </SubmitButton>
  );
};
