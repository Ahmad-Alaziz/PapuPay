"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, CloudCheck, ImageIcon, LoaderCircle } from "lucide-react";
import { stampGlyph, stampIcons } from "@/guest/home/stamp-icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { saveLoyaltyStep } from "@/merchant/actions/loyalty";
import {
  earningStepSchema,
  expiryStepSchema,
  limitsStepSchema,
  rewardStepSchema,
  type ActionResult,
  type EarningValues,
  type ExpiryValues,
  type LimitsValues,
  type RewardValues,
} from "@/merchant/forms";
import {
  defaultRules,
  limits,
  needsNewVersion,
  parseAmountMinor,
  parseCount,
  type CountRange,
  wizardSteps,
  type LoyaltyRules,
  type ProgramCopy,
  type WizardStep,
} from "@/merchant/loyalty-rules";
import type { ThemePreset } from "@/merchant/venue-rules";
import { cn } from "@/lib/utils";
import { usePreviewUpdate } from "./preview-swap";
import { useDictionary } from "./dictionary-context";
import { Notice, Panel } from "./form";
import { TextField } from "./form-fields";
import { GuestCardPreview } from "./loyalty-views";
import { describeRuleItems, formatMoney } from "@/merchant/loyalty-summary";

interface StepValues {
  reward: RewardValues;
  earning: EarningValues;
  limits: LimitsValues;
  expiry: ExpiryValues;
}

export interface WizardVersion {
  id: string;
  version: number;
  stampsRequired: number;
  reward: Record<string, string>;
  earnMethod: string;
  amountPerStampMinor: number | null;
  currency: string;
  createdAt: string;
}

/** The draft the wizard edits, in form shape, built from the stored programme. */
export const valuesToRules = (values: StepValues): { rules: LoyaltyRules; copy: ProgramCopy } => {
  const copy: ProgramCopy = {
    pl: { name: values.reward.name.trim(), reward: values.reward.reward.trim() },
  };
  const count = (raw: string, range: CountRange) => {
    const parsed = parseCount(raw, range);
    return parsed.ok ? parsed.value : null;
  };
  return {
    copy,
    rules: {
      reward: Object.fromEntries(
        Object.entries(copy).map(([language, text]) => [language, text.reward]),
      ),
      stampsRequired:
        count(values.reward.stampsRequired, limits.stamps) ?? defaultRules.stampsRequired,
      earnMethod: values.earning.earnMethod,
      amountPerStampMinor:
        values.earning.earnMethod === "PER_AMOUNT"
          ? parseAmountMinor(values.earning.amountPerStamp)
          : null,
      currency: "PLN",
      maxPerTransaction:
        values.earning.earnMethod === "PER_PURCHASE"
          ? null
          : count(values.limits.maxPerTransaction, limits.perTransaction),
      maxPerDay: count(values.limits.maxPerDay, limits.perDay),
      expiryMonths:
        values.expiry.expiry === "months"
          ? count(values.expiry.expiryMonths, limits.expiryMonths)
          : null,
      requireReceipt: values.earning.requireReceipt,
    },
  };
};

const slide = {
  enter: (direction: number) => ({ x: direction * 40, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction * -40, opacity: 0 }),
};

export interface LoyaltyWizardProps {
  venueId: string;
  venueName: string;
  theme: ThemePreset;
  initial: StepValues;
  initialStep: WizardStep;
  initialCompleted: WizardStep[];
  versions: WizardVersion[];
  latestRules: LoyaltyRules | null;
}

/**
 * The loyalty setup as an instant stepper: each step validates in the browser,
 * the next one slides in straight away, and the step saves in the background.
 * If the save fails, the wizard returns to that step with the error shown.
 */
export const LoyaltyWizard = ({
  venueId,
  venueName,
  theme,
  initial,
  initialStep,
  initialCompleted,
  versions,
  latestRules,
}: LoyaltyWizardProps) => {
  const { t, locale } = useDictionary();
  const copy = t.loyalty;
  const [values, setValues] = useState<StepValues>(initial);
  const [step, setStep] = useState<WizardStep>(initialStep);
  const [direction, setDirection] = useState(1);
  const [completed, setCompleted] = useState(new Set<WizardStep>(initialCompleted));
  const [failure, setFailure] = useState<{
    step: WizardStep;
    field?: string;
    error: string;
  } | null>(null);
  // Saves run one after another, in step order: the limits step is checked
  // against the earning method, so it must not overtake the earning save.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [saving, setSaving] = useState(0);
  // The phone preview's loyalty card shows the goal and reward: spin it while they save.
  const updatingPreview = usePreviewUpdate(saving > 0);
  const reduceMotion = useReducedMotion();
  const index = wizardSteps.indexOf(step);

  useEffect(() => {
    // Keep the address in step with the wizard so a reload returns to the same step.
    window.history.replaceState(window.history.state, "", `?step=${step}`);
  }, [step]);

  const goTo = (target: WizardStep) => {
    if (target === step) return;
    setDirection(wizardSteps.indexOf(target) > index ? 1 : -1);
    setStep(target);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  /** Accepts a valid step: move on now, save behind the scenes. */
  const complete = <K extends keyof StepValues | "review">(
    current: K,
    stepValues: K extends keyof StepValues ? StepValues[K] : null,
  ) => {
    if (current !== "review") setValues((previous) => ({ ...previous, [current]: stepValues }));
    if (current !== "review") setCompleted((previous) => new Set(previous).add(current));
    setFailure(null);
    const next = wizardSteps[wizardSteps.indexOf(current) + 1];
    if (next) goTo(next);
    setSaving((count) => count + 1);
    if (current === "reward") updatingPreview(["loyalty"]);
    queue.current = queue.current.then(async () => {
      const result: ActionResult = await saveLoyaltyStep(venueId, current, stepValues ?? {}).catch(
        () => ({
          ok: false,
          error: "invalid",
        }),
      );
      setSaving((count) => count - 1);
      if (result.ok) {
        if (current === "review") {
          setCompleted((previous) => new Set(previous).add("review"));
          toast.success(t.venue.notices.saved);
        }
        return;
      }
      const message =
        copy.errors[result.error as keyof typeof copy.errors] ?? t.venue.branding.errors.invalid;
      toast.error(message);
      setFailure({ step: current, field: result.field, error: result.error });
      setCompleted((previous) => {
        const next = new Set(previous);
        next.delete(current);
        return next;
      });
      goTo(current);
    });
  };

  const reachable = (target: WizardStep, position: number) =>
    position === 0 || completed.has(target) || completed.has(wizardSteps[position - 1]);
  const draft = valuesToRules(values);
  const changed = latestRules ? needsNewVersion(draft.rules, latestRules) : false;
  const stepFailure = failure?.step === step ? failure : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label={copy.stepOf(index + 1, wizardSteps.length)}>
          <ol className="flex flex-wrap gap-2">
            {wizardSteps.map((target, position) => {
              const active = target === step;
              const done = completed.has(target) && !active && (target !== "review" || !changed);
              const canGo = reachable(target, position) && !active;
              return (
                <li key={target}>
                  <button
                    type="button"
                    disabled={!canGo}
                    aria-current={active ? "step" : undefined}
                    onClick={() => goTo(target)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 text-sm font-semibold transition-colors outline-none focus-visible:outline-3 focus-visible:outline-leaf",
                      active
                        ? "bg-leaf text-cream"
                        : canGo
                          ? "bg-white/70 text-leaf hover:bg-white"
                          : "bg-white/40 text-leaf/45",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-6 place-items-center rounded-full text-xs font-bold",
                        active
                          ? "bg-cream text-leaf"
                          : done
                            ? "bg-leaf text-cream"
                            : "bg-leaf/10 text-leaf/60",
                      )}
                    >
                      {done ? <Check className="size-3.5" /> : position + 1}
                    </span>
                    {copy.steps[target]}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <p
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
        >
          {saving > 0 ? (
            <>
              <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
              {copy.saving}
            </>
          ) : completed.size > 0 && !failure ? (
            <>
              <CloudCheck aria-hidden="true" className="size-3.5" />
              {copy.savedAll}
            </>
          ) : null}
        </p>
      </div>

      <div className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={reduceMotion ? undefined : slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {step === "reward" ? (
              <RewardStep
                defaults={values.reward}
                failure={stepFailure}
                onDone={(stepValues) => complete("reward", stepValues)}
              />
            ) : null}
            {step === "earning" ? (
              <EarningStep
                defaults={values.earning}
                failure={stepFailure}
                onBack={() => goTo("reward")}
                onDone={(stepValues) => complete("earning", stepValues)}
              />
            ) : null}
            {step === "limits" ? (
              <LimitsStep
                defaults={values.limits}
                earnMethod={values.earning.earnMethod}
                failure={stepFailure}
                onBack={() => goTo("earning")}
                onDone={(stepValues) => complete("limits", stepValues)}
              />
            ) : null}
            {step === "expiry" ? (
              <ExpiryStep
                defaults={values.expiry}
                failure={stepFailure}
                onBack={() => goTo("limits")}
                onDone={(stepValues) => complete("expiry", stepValues)}
              />
            ) : null}
            {step === "review" ? (
              <div className="grid gap-6">
                {versions.length > 0 && changed ? (
                  <Notice tone="warning">{copy.review.changedNotice}</Notice>
                ) : null}
                <Panel id="review-title" title={copy.review.title} description={copy.review.body}>
                  <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
                    <div>
                      <h3 className="font-semibold">{copy.review.rulesTitle}</h3>
                      <ul className="mt-3 divide-y divide-border">
                        {describeRuleItems(draft.rules, locale).map(({ text, step: target }) => (
                          <li
                            key={text}
                            className="flex items-start justify-between gap-4 py-3 text-sm leading-relaxed first:pt-0"
                          >
                            <span>{text}</span>
                            {target ? (
                              <button
                                type="button"
                                onClick={() => goTo(target)}
                                className="shrink-0 font-semibold underline-offset-4 hover:underline"
                              >
                                {copy.edit}
                              </button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="mb-3 font-semibold">{copy.review.previewTitle}</h3>
                      <GuestCardPreview
                        copy={draft.copy}
                        rules={draft.rules}
                        locale={locale}
                        theme={theme}
                        venueName={venueName}
                        t={copy}
                      />
                    </div>
                  </div>
                </Panel>
                <Panel id="versions-title" title={copy.review.versionsTitle}>
                  {versions.length ? (
                    <ul className="divide-y divide-border">
                      {changed ? (
                        <li className="py-3 text-sm font-semibold text-papaya-ink first:pt-0">
                          {copy.review.newVersionPending}
                        </li>
                      ) : null}
                      {versions.map((version) => (
                        <li
                          key={version.id}
                          className="flex flex-wrap justify-between gap-2 py-3 text-sm first:pt-0"
                        >
                          <span className="font-semibold">
                            {copy.review.version(version.version)}
                          </span>
                          <span className="text-muted-foreground">
                            {copy.summary.goal(
                              version.stampsRequired,
                              version.reward[locale] ?? version.reward.pl,
                            )}
                            {version.earnMethod === "PER_AMOUNT" && version.amountPerStampMinor
                              ? ` · ${formatMoney(version.amountPerStampMinor, version.currency, locale)}`
                              : ""}
                            {" · "}
                            {new Date(version.createdAt).toLocaleDateString(locale)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">{copy.review.versionsEmpty}</p>
                  )}
                  <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                    {copy.review.versionNote}
                  </p>
                </Panel>
                <StepButtons onBack={() => goTo("expiry")}>
                  <Button
                    type="button"
                    size="lg"
                    variant="primary"
                    disabled={saving > 0 || (failure !== null && failure.step !== "review")}
                    onClick={() => complete("review", null)}
                  >
                    {saving > 0 ? (
                      <LoaderCircle
                        data-icon="inline-start"
                        aria-hidden="true"
                        className="animate-spin"
                      />
                    ) : null}
                    {copy.review.done}
                  </Button>
                </StepButtons>
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

interface StepProps<T> {
  defaults: T;
  failure: { field?: string; error: string } | null;
  onDone: (values: T) => void;
  onBack?: () => void;
}

/** Puts a server-side error back on its field after the wizard returns to the step. */
const useFailure = <T extends FieldValues>(
  form: UseFormReturn<T>,
  failure: StepProps<T>["failure"],
) => {
  useEffect(() => {
    if (failure?.field)
      form.setError(failure.field as Path<T>, { message: failure.error }, { shouldFocus: true });
  }, [failure, form]);
};

interface StepButtonsProps {
  onBack?: () => void;
  children: ReactNode;
}

const StepButtons = ({ onBack, children }: StepButtonsProps) => {
  const { t } = useDictionary();
  return (
    <div className="flex flex-wrap items-center gap-4">
      {children}
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-semibold underline-offset-4 hover:underline"
        >
          {t.loyalty.back}
        </button>
      ) : null}
    </div>
  );
};

const RewardStep = ({ defaults, failure, onDone }: StepProps<RewardValues>) => {
  const { t } = useDictionary();
  const copy = t.loyalty;
  const form = useForm<RewardValues>({
    resolver: zodResolver(rewardStepSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  useFailure(form, failure);
  return (
    <form noValidate onSubmit={form.handleSubmit(onDone)} className="grid gap-6">
      <Panel id="reward-title" title={copy.reward.title} description={copy.reward.body}>
        <div className="grid gap-5">
          <TextField
            control={form.control}
            name="stampsRequired"
            type="number"
            inputMode="numeric"
            label={copy.reward.stampsLabel}
            description={copy.reward.stampsHint}
            messages={copy.errors}
            min={limits.stamps.min}
            max={limits.stamps.max}
            className="max-w-xs"
          />
          <TextField
            control={form.control}
            name="name"
            label={copy.reward.nameLabel}
            placeholder={copy.reward.namePlaceholder}
            messages={copy.errors}
            maxLength={limits.name.max}
          />
          <TextField
            control={form.control}
            name="reward"
            label={copy.reward.rewardLabel}
            placeholder={copy.reward.rewardPlaceholder}
            messages={copy.errors}
            maxLength={limits.reward.max}
          />
          <Controller
            control={form.control}
            name="stampIcon"
            render={({ field }) => (
              <Field>
                <FieldLabel id="stamp-icon-label">{copy.reward.stampIconLabel}</FieldLabel>
                <p className="-mt-1 text-sm text-muted-foreground">{copy.reward.stampIconHint}</p>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  aria-labelledby="stamp-icon-label"
                  className="grid grid-cols-3 gap-2 sm:grid-cols-6"
                >
                  {stampIcons.map((icon) => (
                    <label
                      key={icon}
                      className="grid cursor-pointer justify-items-center gap-2 rounded-2xl border border-border bg-white/60 px-2 py-3 text-center text-xs font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf has-data-[state=checked]:border-leaf has-data-[state=checked]:ring-3 has-data-[state=checked]:ring-leaf/15"
                    >
                      <RadioGroupItem value={icon} className="sr-only" />
                      <span
                        aria-hidden="true"
                        className="grid size-10 place-items-center rounded-full bg-cream text-leaf [--lcf-text:var(--cream)]"
                      >
                        {icon === "logo" ? <ImageIcon className="size-5" /> : stampGlyph(icon, 18)}
                      </span>
                      {copy.reward.stampIcons[icon]}
                    </label>
                  ))}
                </RadioGroup>
              </Field>
            )}
          />
        </div>
      </Panel>
      <StepButtons>
        <Button type="submit" size="lg" variant="primary">
          {copy.next}
        </Button>
      </StepButtons>
    </form>
  );
};

const choiceCard =
  "grid cursor-pointer gap-1 rounded-2xl border border-border bg-white/60 p-5 has-data-[state=checked]:border-leaf has-data-[state=checked]:ring-3 has-data-[state=checked]:ring-leaf/15";

const EarningStep = ({ defaults, failure, onDone, onBack }: StepProps<EarningValues>) => {
  const { t } = useDictionary();
  const copy = t.loyalty;
  const form = useForm<EarningValues>({
    resolver: zodResolver(earningStepSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  useFailure(form, failure);
  const method = useWatch({ control: form.control, name: "earnMethod" });

  return (
    <form noValidate onSubmit={form.handleSubmit(onDone)} className="grid gap-6">
      <Panel id="earning-title" title={copy.earning.title} description={copy.earning.body}>
        <Controller
          control={form.control}
          name="earnMethod"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={field.onChange}
              className="grid gap-3"
              aria-label={copy.earning.title}
            >
              {(["PER_PURCHASE", "PER_ITEM", "PER_AMOUNT"] as const).map((value) => (
                <label key={value} className={choiceCard}>
                  <span className="flex items-center gap-3">
                    <RadioGroupItem value={value} />
                    <span className="font-semibold">{copy.earning.methods[value].label}</span>
                    {value === "PER_PURCHASE" ? (
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold">
                        {copy.earning.recommended}
                      </span>
                    ) : null}
                  </span>
                  <span className="pl-7 text-sm leading-relaxed text-muted-foreground">
                    {copy.earning.methods[value].body}
                  </span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
        <AnimatePresence initial={false}>
          {method === "PER_AMOUNT" ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <TextField
                control={form.control}
                name="amountPerStamp"
                inputMode="decimal"
                label={copy.earning.amountLabel}
                description={copy.earning.amountHint}
                messages={copy.errors}
                placeholder="20"
                className="mt-5 max-w-xs"
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <Controller
          control={form.control}
          name="requireReceipt"
          render={({ field }) => (
            <label className="mt-6 flex items-start gap-3 rounded-2xl bg-muted/50 p-5">
              <Checkbox
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                className="mt-0.5"
              />
              <span>
                <span className="block font-semibold">{copy.earning.receiptLabel}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">
                  {copy.earning.receiptHint}
                </span>
              </span>
            </label>
          )}
        />
      </Panel>
      <StepButtons onBack={onBack}>
        <Button type="submit" size="lg" variant="primary">
          {copy.next}
        </Button>
      </StepButtons>
    </form>
  );
};

const LimitsStep = ({
  defaults,
  failure,
  onDone,
  onBack,
  earnMethod,
}: StepProps<LimitsValues> & { earnMethod: EarningValues["earnMethod"] }) => {
  const { t } = useDictionary();
  const copy = t.loyalty;
  const form = useForm<LimitsValues>({
    resolver: zodResolver(limitsStepSchema(earnMethod)),
    defaultValues: defaults,
    mode: "onTouched",
  });
  useFailure(form, failure);

  return (
    <form noValidate onSubmit={form.handleSubmit(onDone)} className="grid gap-6">
      <Panel id="limits-title" title={copy.limits.title} description={copy.limits.body}>
        <div className="grid gap-6 sm:grid-cols-2">
          {earnMethod === "PER_PURCHASE" ? (
            <Field className="gap-2">
              <FieldLabel className="text-sm font-semibold text-leaf">
                {copy.limits.perTransactionLabel}
              </FieldLabel>
              <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm leading-relaxed">
                1 · {copy.limits.perTransactionFixed}
              </p>
            </Field>
          ) : (
            <TextField
              control={form.control}
              name="maxPerTransaction"
              type="number"
              inputMode="numeric"
              label={copy.limits.perTransactionLabel}
              placeholder={copy.limits.noLimit}
              messages={copy.errors}
              min={limits.perTransaction.min}
              max={limits.perTransaction.max}
            />
          )}
          <TextField
            control={form.control}
            name="maxPerDay"
            type="number"
            inputMode="numeric"
            label={copy.limits.perDayLabel}
            description={copy.limits.perDayHint}
            placeholder={copy.limits.noLimit}
            messages={copy.errors}
            min={limits.perDay.min}
            max={limits.perDay.max}
          />
        </div>
      </Panel>
      <StepButtons onBack={onBack}>
        <Button type="submit" size="lg" variant="primary">
          {copy.next}
        </Button>
      </StepButtons>
    </form>
  );
};

const ExpiryStep = ({ defaults, failure, onDone, onBack }: StepProps<ExpiryValues>) => {
  const { t } = useDictionary();
  const copy = t.loyalty;
  const form = useForm<ExpiryValues>({
    resolver: zodResolver(expiryStepSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  useFailure(form, failure);
  const mode = useWatch({ control: form.control, name: "expiry" });

  return (
    <form noValidate onSubmit={form.handleSubmit(onDone)} className="grid gap-6">
      <Panel id="expiry-title" title={copy.expiry.title} description={copy.expiry.body}>
        <Controller
          control={form.control}
          name="expiry"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={field.onChange}
              className="grid gap-3"
              aria-label={copy.expiry.title}
            >
              <label className={choiceCard}>
                <span className="flex items-center gap-3">
                  <RadioGroupItem value="never" />
                  <span className="font-semibold">{copy.expiry.never}</span>
                </span>
                <span className="pl-7 text-sm text-muted-foreground">{copy.expiry.neverHint}</span>
              </label>
              <label className={choiceCard}>
                <span className="flex items-center gap-3">
                  <RadioGroupItem value="months" />
                  <span className="font-semibold">{copy.expiry.after}</span>
                </span>
                <span className="pl-7 text-sm leading-relaxed text-muted-foreground">
                  {copy.expiry.afterHint}
                </span>
              </label>
            </RadioGroup>
          )}
        />
        <AnimatePresence initial={false}>
          {mode === "months" ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <TextField
                control={form.control}
                name="expiryMonths"
                type="number"
                inputMode="numeric"
                label={copy.expiry.monthsLabel}
                messages={copy.errors}
                min={limits.expiryMonths.min}
                max={limits.expiryMonths.max}
                className="mt-5 max-w-[10rem]"
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </Panel>
      <StepButtons onBack={onBack}>
        <Button type="submit" size="lg" variant="primary">
          {copy.next}
        </Button>
      </StepButtons>
    </form>
  );
};
