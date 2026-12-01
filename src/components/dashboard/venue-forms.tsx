"use client";

import { useTransition } from "react";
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
import { fonts, themePresetNames, themePresets } from "@/merchant/venue-rules";
import { useDictionary } from "./dictionary-context";
import { Panel } from "./form";
import { SelectField, SubmitButton, TextField } from "./form-fields";
import { usePreviewUpdate, type PreviewPart } from "./preview-swap";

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

export interface BrandingFormProps {
  venueId: string;
  defaults: BrandingValues;
}

export const BrandingForm = ({ venueId, defaults }: BrandingFormProps) => {
  const { t } = useDictionary();
  const copy = t.venue.branding;
  const form = useForm<BrandingValues>({
    resolver: zodResolver(brandingSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  const { pending, run } = useSave(form, copy.errors);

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
          ...(changed(["themePreset", "font"]) ? (["theme"] as const) : []),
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
                onValueChange={field.onChange}
                className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3"
              >
                {themePresetNames.map((preset) => {
                  const colours = themePresets[preset];
                  return (
                    <label
                      key={preset}
                      className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border bg-white/60 p-4 has-data-[state=checked]:border-leaf has-data-[state=checked]:ring-3 has-data-[state=checked]:ring-leaf/15"
                    >
                      <RadioGroupItem value={preset} className="sr-only" />
                      <span aria-hidden="true" className="flex -space-x-1.5">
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
