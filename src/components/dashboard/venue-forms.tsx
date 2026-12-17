"use client";

import { useTransition, useEffect, useState } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Button } from "@/components/ui/button";
import {
  clearReviews,
  clearWifi,
  saveBranding,
  saveReviews,
  saveWifi,
} from "@/merchant/actions/venue-settings";
import {
  brandingSchema,
  reviewsSchema,
  wifiSchema,
  type ActionResult,
  type BrandingValues,
  type ReviewsValues,
  type WifiValues,
} from "@/merchant/forms";
import { colorKeys } from "@/merchant/guest-options";
import { fonts, themePresetNames, themePresets, type ThemePreset } from "@/merchant/venue-rules";
import { useDictionary } from "./dictionary-context";
import { Panel } from "./form";
import { SelectField, SubmitButton, TextField } from "./form-fields";
import { useGuestDraft, usePreviewUpdate, type PreviewPart } from "./preview-swap";

/**
 * Runs a save without leaving the page: field errors land under their field,
 * other errors in a toast. The parts of the phone preview it affects show a
 * spinner meanwhile, then swipe to whatever changed when the refreshed page
 * arrives.
 */
const useSave = <T extends FieldValues>(
  form: UseFormReturn<T>,
  messages: Record<string, string>,
) => {
  const [pending, startTransition] = useTransition();
  const { t } = useDictionary();
  const updating = usePreviewUpdate(pending);

  const run = (parts: PreviewPart[], save: () => Promise<ActionResult>, onSaved?: () => void) => {
    updating(parts);
    startTransition(async () => {
      const result: ActionResult = await save().catch(() => ({ ok: false, error: "invalid" }));
      if (result.ok) {
        toast.success(t.venue.notices.saved);
        onSaved?.();
        return;
      }
      const message = messages[result.error] ?? messages.invalid;
      if (result.field && result.field in form.getValues()) {
        form.setError(result.field as Path<T>, { message: result.error }, { shouldFocus: true });
      } else {
        toast.error(message);
      }
    });
  };

  return { pending, run };
};

const ColorField = ({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) => {
  const [input, setInput] = useState<string>();
  const valid = input === undefined || /^#?[a-f0-9]{6}$/i.test(input);
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-white/70 p-3 focus-within:ring-2 focus-within:ring-leaf/30">
      <label
        className="relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-black/10"
        style={{ backgroundColor: value }}
      >
        <input
          aria-label={label}
          type="color"
          value={value}
          onChange={(event) => {
            setInput(undefined);
            change(event.currentTarget.value);
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      <label className="grid min-w-0 flex-1 gap-1">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <input
          type="text"
          dir="ltr"
          aria-label={label + " HEX"}
          aria-invalid={!valid}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          value={input ?? value.toUpperCase()}
          onBlur={() => setInput(undefined)}
          onChange={(event) => {
            const next = event.currentTarget.value.trim();
            setInput(next);
            if (/^#?[a-f0-9]{6}$/i.test(next)) change("#" + next.replace("#", "").toLowerCase());
          }}
          className="min-w-0 bg-transparent font-mono text-sm font-bold uppercase text-leaf outline-none aria-invalid:text-destructive"
        />
      </label>
    </div>
  );
};

export interface BrandingFormProps {
  venueId: string;
  defaults: BrandingValues;
}

export const BrandingForm = ({ venueId, defaults }: BrandingFormProps) => {
  const { t } = useDictionary();
  const copy = t.venue.branding;
  const { locale } = useDictionary();
  const { update } = useGuestDraft();
  const colorLabels = {
    en: ["Brand", "Actions", "Background", "Tiles", "Secondary text"],
    pl: ["Marka", "Przyciski", "Tło", "Kafelki", "Tekst pomocniczy"],
    uk: ["Бренд", "Кнопки", "Фон", "Картки", "Другорядний текст"],
    ru: ["Бренд", "Кнопки", "Фон", "Карточки", "Вторичный текст"],
    ar: ["العلامة", "الأزرار", "الخلفية", "البطاقات", "النص الثانوي"],
  }[locale];
  const form = useForm<BrandingValues>({
    resolver: zodResolver(brandingSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  const { pending, run } = useSave(form, copy.errors);
  const preset = useWatch({ control: form.control, name: "themePreset" }) as ThemePreset;
  useEffect(() => {
    return form.subscribe({
      formState: { values: true },
      callback: ({ values }) => update({ ...values }),
    });
  }, [form, update]);

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={form.handleSubmit((values) => {
        // Only the parts of the phone whose fields changed show as updating.
        const saved = form.formState.defaultValues ?? {};
        const changed = (keys: (keyof BrandingValues)[]) =>
          keys.some((key) => values[key] !== saved[key]);
        const parts: PreviewPart[] = [
          ...(changed(["venueName", "address"]) ? (["identity"] as const) : []),
          ...(changed(["themePreset", "font", "colors"]) ? (["theme"] as const) : []),
        ];
        run(
          parts,
          () => saveBranding(venueId, values),
          () => form.reset(values),
        );
      })}
    >
      <Panel id="details-title" title={copy.detailsTitle}>
        <div className="grid gap-5">
          <TextField
            control={form.control}
            name="venueName"
            label={copy.nameLabel}
            messages={copy.errors}
            maxLength={80}
          />
          <TextField
            control={form.control}
            name="address"
            label={copy.addressLabel}
            description={copy.addressHint}
            messages={copy.errors}
            maxLength={160}
            autoComplete="street-address"
          />
          <TextField
            control={form.control}
            name="mapUrl"
            type="url"
            label={copy.mapLabel}
            description={copy.mapHint}
            messages={copy.errors}
            placeholder="https://maps.app.goo.gl/…"
          />
        </div>
      </Panel>

      <Panel id="theme-title" title={copy.themeTitle} description={copy.themeBody}>
        <Controller
          control={form.control}
          name="themePreset"
          render={({ field }) => (
            <Field className="gap-3">
              <FieldLabel className="text-sm font-semibold text-leaf">{copy.themeLabel}</FieldLabel>
              <RadioGroup
                value={field.value}
                onValueChange={(value) => {
                  form.setValue("colors", {}, { shouldDirty: true });
                  field.onChange(value);
                }}
                className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3"
              >
                {themePresetNames.map((preset) => {
                  const colours = themePresets[preset];
                  return (
                    <label
                      key={preset}
                      className="flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-2xl border border-border bg-white/60 p-4 has-focus-visible:ring-2 has-data-[state=checked]:border-leaf has-data-[state=checked]:ring-3 has-data-[state=checked]:ring-leaf/15"
                    >
                      <RadioGroupItem value={preset} className="sr-only" />
                      <span aria-hidden="true" className="flex -space-x-1.5 rtl:space-x-reverse">
                        {[colours.background, colours.surface, colours.accent, colours.ink].map(
                          (colour) => (
                            <span
                              key={colour}
                              className="size-6 rounded-full border-2 border-white shadow-sm"
                              style={{ background: colour }}
                            />
                          ),
                        )}
                      </span>
                      <span className="text-sm font-semibold">{copy.presets[preset]}</span>
                    </label>
                  );
                })}
              </RadioGroup>
            </Field>
          )}
        />
        <Controller
          name="colors"
          control={form.control}
          render={({ field }) => (
            <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
              {colorKeys.map((key, index) => (
                <ColorField
                  key={preset + key}
                  label={colorLabels[index]}
                  value={field.value?.[key] ?? themePresets[preset][key]}
                  change={(value) => field.onChange({ ...field.value, [key]: value })}
                />
              ))}
              {Object.keys(field.value ?? {}).length > 0 && (
                <button
                  type="button"
                  className="rounded-2xl border border-dashed border-leaf/30 p-3 text-sm font-semibold text-leaf hover:bg-secondary"
                  onClick={() => field.onChange({})}
                >
                  {
                    {
                      en: "Reset colours",
                      pl: "Przywróć kolory",
                      uk: "Скинути кольори",
                      ru: "Сбросить цвета",
                      ar: "إعادة ضبط الألوان",
                    }[locale]
                  }
                </button>
              )}
            </div>
          )}
        />
        <SelectField
          control={form.control}
          name="font"
          label={copy.fontLabel}
          className="mt-6 max-w-sm"
          // Radix selects can't hold an empty value, so "theme" stands for the preset's own font.
          options={[
            { value: "theme", label: copy.fontDefault },
            ...fonts.map((font) => ({ value: font, label: copy.fonts[font] })),
          ]}
        />
      </Panel>

      <div>
        {/* Nothing to save until something changes. */}
        <SubmitButton pending={pending} disabled={!form.formState.isDirty}>
          {t.venue.save}
        </SubmitButton>
      </div>
    </form>
  );
};

export interface WifiFormProps {
  venueId: string;
  defaults: WifiValues;
  savedSecurity: string | null;
  hasWifi: boolean;
}

export const WifiForm = ({ venueId, defaults, savedSecurity, hasWifi }: WifiFormProps) => {
  const { t } = useDictionary();
  const copy = t.venue.wifi;
  const form = useForm<WifiValues>({
    resolver: zodResolver(wifiSchema(savedSecurity)),
    defaultValues: defaults,
    mode: "onTouched",
  });
  const { pending, run } = useSave(form, copy.errors);
  const [clearing, startClearing] = useTransition();
  const clearingPreview = usePreviewUpdate(clearing);
  const security = useWatch({ control: form.control, name: "security" });

  return (
    <Panel id="network-title" title={copy.formTitle}>
      <form
        noValidate
        className="grid gap-5"
        onSubmit={form.handleSubmit((values) =>
          run(
            ["wifi"],
            () => saveWifi(venueId, values),
            () => form.reset({ ...values, password: "" }),
          ),
        )}
      >
        <TextField
          control={form.control}
          name="ssid"
          label={copy.ssidLabel}
          description={copy.ssidHint}
          messages={copy.errors}
          maxLength={32}
          autoComplete="off"
          spellCheck={false}
        />
        <SelectField
          control={form.control}
          name="security"
          label={copy.securityLabel}
          options={(["WPA", "WEP", "NOPASS"] as const).map((value) => ({
            value,
            label: copy.security[value],
          }))}
        />
        {security !== "NOPASS" ? (
          <TextField
            control={form.control}
            name="password"
            type="password"
            label={copy.passwordLabel}
            description={savedSecurity === security ? copy.passwordKeep : copy.passwordHint}
            messages={copy.errors}
            autoComplete="new-password"
            maxLength={64}
          />
        ) : null}
        <div className="flex flex-wrap gap-3">
          <SubmitButton pending={pending} disabled={clearing || !form.formState.isDirty}>
            {t.venue.save}
          </SubmitButton>
          {hasWifi ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending || clearing}
              onClick={() => {
                clearingPreview(["wifi"]);
                startClearing(async () => {
                  const result = await clearWifi(venueId).catch(() => ({ ok: false }) as const);
                  if (result.ok) {
                    toast.success(t.venue.notices.cleared);
                    form.reset({ ssid: "", security: "WPA", password: "" });
                  } else toast.error(copy.errors.invalid);
                });
              }}
            >
              {copy.clear}
            </Button>
          ) : null}
        </div>
      </form>
    </Panel>
  );
};

export interface ReviewsFormProps {
  venueId: string;
  defaults: ReviewsValues;
  testLabel: string;
}

export const ReviewsForm = ({ venueId, defaults, testLabel }: ReviewsFormProps) => {
  const { t } = useDictionary();
  const copy = t.venue.reviews;
  const form = useForm<ReviewsValues>({
    resolver: zodResolver(reviewsSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  const { pending, run } = useSave(form, copy.errors);
  const [clearing, startClearing] = useTransition();
  const clearingPreview = usePreviewUpdate(clearing);
  // The saved link: the form's defaults, which a successful save resets to.
  const saved = form.formState.defaultValues?.reviewUrl ?? "";

  return (
    <Panel id="review-link-title" title={copy.formTitle}>
      <form
        noValidate
        className="grid gap-5"
        onSubmit={form.handleSubmit((values) =>
          run(
            ["reviews"],
            () => saveReviews(venueId, values),
            () => form.reset(values),
          ),
        )}
      >
        <TextField
          control={form.control}
          name="reviewUrl"
          type="url"
          label={copy.linkLabel}
          description={copy.linkHint}
          messages={copy.errors}
          placeholder="https://g.page/r/…/review"
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton pending={pending} disabled={clearing || !form.formState.isDirty}>
            {t.venue.save}
          </SubmitButton>
          {saved ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending || clearing}
              onClick={() => {
                clearingPreview(["reviews"]);
                startClearing(async () => {
                  const result = await clearReviews(venueId).catch(() => ({ ok: false }) as const);
                  if (result.ok) {
                    toast.success(t.venue.notices.cleared);
                    form.reset({ reviewUrl: "" });
                  } else toast.error(t.venue.branding.errors.invalid);
                });
              }}
            >
              {copy.clear}
            </Button>
          ) : null}
          {saved && !form.formState.isDirty ? (
            <a
              href={saved}
              target="_blank"
              rel="noreferrer"
              className="ml-1 text-sm font-semibold underline underline-offset-4"
            >
              {testLabel}
            </a>
          ) : null}
        </div>
      </form>
    </Panel>
  );
};
