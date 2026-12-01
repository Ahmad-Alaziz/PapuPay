"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Gift, LoaderCircle, Minus, Plus, ScanLine, Undo2, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cardAction,
  lookupCard,
  type CounterError,
  type CounterInput,
} from "@/merchant/actions/counter";
import type { CounterCard } from "@/merchant/cards/store";
import { intlLocale } from "@/merchant/i18n/config";
import { parseAmountMinor, stampsForPurchase } from "@/merchant/loyalty-rules";
import { cn } from "@/lib/utils";
import { useDictionary } from "./dictionary-context";
import { fieldInputClass } from "./form-fields";
import { formatMoney } from "./loyalty-views";
import { QrScanner } from "./qr-scanner";

const isCardQr = (value: string) => /^pp_[\w-]{24}$/.test(value);
const formatCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

interface Done {
  message: string;
  note?: string;
  tone: "stamp" | "reward" | "undo";
}

export interface CounterScreenProps {
  venueId: string;
  canUndo: boolean;
}

/**
 * The Counter: scan, see the card, add stamps or give the reward, and back to
 * scanning. Each action gets an ID when it's first tried; a retry after a
 * dropped connection reuses it, so the stamp still counts only once.
 */
export const CounterScreen = ({ venueId, canUndo }: CounterScreenProps) => {
  const { t, locale } = useDictionary();
  const copy = t.counter;
  const reduceMotion = useReducedMotion();
  const [presented, setPresented] = useState<string | null>(null);
  const [card, setCard] = useState<CounterCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [looking, startLooking] = useTransition();
  const [manual, setManual] = useState("");

  const lookUp = (value: string) => {
    setError(null);
    setDone(null);
    setPresented(value);
    startLooking(async () => {
      const result = await lookupCard(venueId, value).catch(() => ({
        ok: false as const,
        error: "failed" as const,
      }));
      if (result.ok) setCard(result.card);
      else {
        setPresented(null);
        setError(copy.errors[result.error]);
      }
    });
  };

  const close = () => {
    setPresented(null);
    setCard(null);
    setDone(null);
    setError(null);
  };

  // After a stamp, back to scanning on its own, unless a reward is now waiting.
  useEffect(() => {
    if (!done || (card && card.balance.rewardsAvailable > 0 && done.tone === "stamp")) return;
    const timer = setTimeout(close, done.tone === "undo" ? 4000 : 3000);
    return () => clearTimeout(timer);
  }, [done, card]);

  const scanning = !presented;

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5">
      <AnimatePresence mode="wait" initial={false}>
        {scanning ? (
          <motion.div
            key="scan"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -40 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="grid gap-5"
          >
            <QrScanner
              active={scanning && !looking}
              accept={isCardQr}
              onCode={lookUp}
              labels={copy}
            />
            {error ? (
              <p
                role="alert"
                className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
              >
                {error}
              </p>
            ) : null}
            <form
              className="grid gap-2"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                if (manual.trim()) lookUp(manual);
              }}
            >
              <label htmlFor="counter-code" className="text-sm font-semibold text-leaf">
                {copy.manualLabel}
              </label>
              <div className="flex gap-2">
                <Input
                  id="counter-code"
                  value={manual}
                  onChange={(event) => setManual(event.target.value.toUpperCase())}
                  placeholder={copy.manualPlaceholder}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  className={cn(fieldInputClass, "font-mono tracking-[0.2em] uppercase")}
                />
                <Button
                  type="submit"
                  size="lg"
                  variant="primary"
                  className="h-12"
                  disabled={looking || manual.trim().length < 8}
                >
                  {looking ? (
                    <LoaderCircle
                      data-icon="inline-start"
                      aria-hidden="true"
                      className="animate-spin"
                    />
                  ) : null}
                  {copy.find}
                </Button>
              </div>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="card"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 40 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {card ? (
              <CardPanel
                key={card.checkout}
                venueId={venueId}
                presented={presented}
                card={card}
                canUndo={canUndo}
                done={done}
                onChange={(next, outcome) => {
                  setCard(next);
                  setDone(outcome);
                }}
                onClose={close}
                locale={locale}
              />
            ) : (
              <div
                role="status"
                className="grid h-64 place-items-center rounded-[1.75rem] bg-card text-muted-foreground"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  {copy.looking}
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface CardPanelProps {
  venueId: string;
  presented: string;
  card: CounterCard;
  canUndo: boolean;
  done: Done | null;
  onChange: (card: CounterCard, done: Done) => void;
  onClose: () => void;
  locale: keyof typeof intlLocale;
}

const CardPanel = ({
  venueId,
  presented,
  card,
  canUndo,
  done,
  onChange,
  onClose,
  locale,
}: CardPanelProps) => {
  const { t } = useDictionary();
  const copy = t.counter;
  const { rules, balance } = card;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState(1);
  const [amount, setAmount] = useState("");
  const [receipt, setReceipt] = useState("");
  const [undoing, setUndoing] = useState<{ id: string; reason: string } | null>(null);
  // One ID per attempted action; kept for a retry after a dropped connection, renewed once it's saved.
  const actionId = useRef<string>(crypto.randomUUID());

  const reward = rules.reward[locale] ?? rules.reward.pl ?? "";
  const leftToday =
    rules.maxPerDay === null ? null : Math.max(0, rules.maxPerDay - card.stampsToday);
  const maxItems = rules.maxPerTransaction ?? 50;
  const amountMinor = parseAmountMinor(amount);
  const wouldStamp = stampsForPurchase(rules, { items, amountMinor: amountMinor ?? 0 });
  const stamps = leftToday === null ? wouldStamp : Math.min(wouldStamp, leftToday);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "short" }).format(
      new Date(iso),
    );
  const time = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale[locale], {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  const run = (
    input: CounterInput,
    outcome: (stampsAdded: number, limitedByDay: boolean) => Done,
  ) => {
    setError(null);
    startTransition(async () => {
      let result;
      try {
        result = await cardAction(venueId, presented, actionId.current, input);
      } catch {
        // No answer: keep the same action ID, so retrying can't count twice.
        setError(copy.errors.failed);
        return;
      }
      if (!result.ok) {
        setError(copy.errors[result.error as CounterError] ?? copy.errors.failed);
        actionId.current = crypto.randomUUID();
        return;
      }
      actionId.current = crypto.randomUUID();
      navigator.vibrate?.([30, 50, 30]);
      setAmount("");
      setReceipt("");
      setItems(1);
      onChange(result.card, outcome(result.stampsAdded, result.limitedByDay));
    });
  };

  const stamp = () =>
    run(
      {
        kind: "stamp",
        ...(rules.earnMethod === "PER_ITEM" ? { items } : {}),
        ...(rules.earnMethod === "PER_AMOUNT" ? { amount } : {}),
        ...(rules.requireReceipt || receipt.trim() ? { receipt } : {}),
      },
      (added, limited) => ({
        message: copy.stamped(added),
        note: limited ? copy.limitedByDay : undefined,
        tone: "stamp",
      }),
    );

  const canStamp = stamps > 0 && (!rules.requireReceipt || receipt.trim().length >= 2) && !pending;

  return (
    <section
      aria-label={formatCode(card.code)}
      className="overflow-hidden rounded-[1.75rem] border border-border bg-card"
    >
      <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <p className="font-mono text-lg font-bold tracking-[0.15em]">{formatCode(card.code)}</p>
          <p className="text-xs text-muted-foreground">{copy.joined(date(card.joinedAt))}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.close}
          className="grid size-10 place-items-center rounded-full text-leaf/70 outline-none hover:bg-leaf/[0.07] focus-visible:outline-3 focus-visible:outline-leaf"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>

      <div className="grid gap-5 px-5 py-5">
        <div className="grid gap-3">
          <Stamps count={balance.stamps} goal={balance.goal} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading text-2xl font-bold">
              {copy.progress(balance.stamps, balance.goal)}
            </p>
            {balance.rewardsAvailable > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-papaya px-3 py-1 text-sm font-bold text-leaf">
                <Gift aria-hidden="true" className="size-4" />
                {copy.rewardsReady(balance.rewardsAvailable)}
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {copy.reward(reward)}
            {balance.nextExpiry ? ` · ${copy.expires(date(balance.nextExpiry))}` : ""}
          </p>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {done ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              role="status"
              className={cn(
                "flex items-center gap-3 rounded-2xl px-4 py-4",
                done.tone === "undo" ? "bg-muted text-leaf" : "bg-secondary text-leaf",
              )}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-leaf text-cream">
                {done.tone === "undo" ? (
                  <Undo2 aria-hidden="true" className="size-5" />
                ) : (
                  <Check aria-hidden="true" className="size-5" />
                )}
              </span>
              <span>
                <span className="block font-bold">{done.message}</span>
                {done.note ? <span className="block text-sm">{done.note}</span> : null}
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {error ? (
          <p
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}

        {balance.rewardsAvailable > 0 ? (
          <Button
            type="button"
            size="xl"
            variant="leaf"
            disabled={pending}
            onClick={() =>
              run({ kind: "redeem" }, () => ({ message: copy.redeemed, tone: "reward" }))
            }
          >
            <Gift data-icon="inline-start" aria-hidden="true" />
            {copy.giveReward}
          </Button>
        ) : null}

        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canStamp) stamp();
          }}
        >
          {rules.earnMethod === "PER_ITEM" ? (
            <div className="grid gap-2">
              <span id="counter-items" className="text-sm font-semibold text-leaf">
                {copy.itemsLabel}
              </span>
              <div role="group" aria-labelledby="counter-items" className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  aria-label={copy.fewer}
                  disabled={items <= 1}
                  onClick={() => setItems((n) => n - 1)}
                >
                  <Minus aria-hidden="true" />
                </Button>
                <output
                  aria-live="polite"
                  className="min-w-10 text-center font-heading text-3xl font-bold"
                >
                  {items}
                </output>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  aria-label={copy.more}
                  disabled={items >= maxItems}
                  onClick={() => setItems((n) => n + 1)}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}

          {rules.earnMethod === "PER_AMOUNT" ? (
            <div className="grid gap-2">
              <label htmlFor="counter-amount" className="text-sm font-semibold text-leaf">
                {copy.amountLabel(rules.currency === "PLN" ? "zł" : rules.currency)}
              </label>
              <div className="flex items-center gap-3">
                <Input
                  id="counter-amount"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0,00"
                  className={cn(fieldInputClass, "max-w-40 text-lg font-semibold")}
                />
                <span aria-live="polite" className="font-semibold">
                  {amountMinor ? copy.amountPreview(wouldStamp) : ""}
                </span>
              </div>
              {rules.amountPerStampMinor ? (
                <p className="text-sm text-muted-foreground">
                  {t.loyalty.summary.perAmount(
                    formatMoney(rules.amountPerStampMinor, rules.currency, locale),
                  )}
                  . {copy.amountRemainder}
                </p>
              ) : null}
            </div>
          ) : null}

          {rules.requireReceipt ? (
            <div className="grid gap-2">
              <label htmlFor="counter-receipt" className="text-sm font-semibold text-leaf">
                {copy.receiptLabel}
              </label>
              <Input
                id="counter-receipt"
                value={receipt}
                onChange={(event) => setReceipt(event.target.value)}
                autoComplete="off"
                maxLength={80}
                aria-describedby="counter-receipt-hint"
                className={fieldInputClass}
              />
              <p id="counter-receipt-hint" className="text-sm text-muted-foreground">
                {copy.receiptHint}
              </p>
            </div>
          ) : null}

          {leftToday !== null && leftToday <= (rules.maxPerTransaction ?? 1) ? (
            <p className="text-sm font-medium text-papaya-ink">
              {leftToday === 0 ? copy.dayLimitReached : copy.dayLimit(leftToday)}
            </p>
          ) : null}

          <Button type="submit" size="xl" variant="primary" disabled={!canStamp}>
            {pending ? (
              <LoaderCircle data-icon="inline-start" aria-hidden="true" className="animate-spin" />
            ) : (
              <Plus data-icon="inline-start" aria-hidden="true" />
            )}
            {pending
              ? copy.working
              : rules.earnMethod === "PER_PURCHASE"
                ? copy.stampOne
                : copy.stampMany(Math.max(stamps, 0))}
          </Button>
        </form>

        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          <ScanLine data-icon="inline-start" aria-hidden="true" />
          {copy.next}
        </Button>
      </div>

      {card.history.length > 0 ? (
        <div className="border-t border-border px-5 py-4">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            {copy.history}
          </h3>
          <ul className="mt-2 divide-y divide-border">
            {card.history.slice(0, 8).map((event) => (
              <li key={event.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span
                  className={cn("min-w-0", event.reversed && "text-muted-foreground line-through")}
                >
                  <span className="font-semibold">
                    {event.kind === "STAMP"
                      ? copy.historyStamp(event.stamps)
                      : event.kind === "REDEEM"
                        ? copy.historyRedeem
                        : copy.historyReversal}
                  </span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {time(event.createdAt)}
                    {event.actorName ? ` ${copy.by(event.actorName)}` : ""}
                    {event.reason ? ` · ${event.reason}` : ""}
                  </span>
                </span>
                {event.reversed ? (
                  <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                    {copy.reversedTag}
                  </span>
                ) : canUndo && event.kind !== "REVERSAL" ? (
                  <button
                    type="button"
                    onClick={() => setUndoing({ id: event.id, reason: "" })}
                    className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-destructive outline-none hover:bg-destructive/10 focus-visible:outline-3 focus-visible:outline-leaf"
                  >
                    {copy.undo}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <AlertDialog
        open={undoing !== null}
        onOpenChange={(open) => !open && !pending && setUndoing(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.undoTitle}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="grid gap-2 pt-2 text-left">
                <label htmlFor="counter-undo-reason" className="text-sm font-semibold text-leaf">
                  {copy.undoReason}
                </label>
                <Input
                  id="counter-undo-reason"
                  value={undoing?.reason ?? ""}
                  onChange={(event) =>
                    setUndoing((current) => current && { ...current, reason: event.target.value })
                  }
                  placeholder={copy.undoReasonPlaceholder}
                  maxLength={160}
                  className={fieldInputClass}
                />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{copy.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending || (undoing?.reason.trim().length ?? 0) < 3}
              onClick={(event) => {
                event.preventDefault();
                if (!undoing) return;
                const target = undoing;
                run({ kind: "reverse", eventId: target.id, reason: target.reason }, () => {
                  setUndoing(null);
                  return { message: copy.undone, tone: "undo" };
                });
              }}
            >
              {pending ? (
                <LoaderCircle
                  data-icon="inline-start"
                  aria-hidden="true"
                  className="animate-spin"
                />
              ) : null}
              {copy.undoConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

interface StampsProps {
  count: number;
  goal: number;
}

/** The card's stamps as dots, or a bar when the goal is too big for dots. */
const Stamps = ({ count, goal }: StampsProps) => {
  if (goal > 12) {
    return (
      <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-leaf/10">
        <div
          className="h-full rounded-full bg-papaya transition-[width] duration-500"
          style={{ width: `${(count / goal) * 100}%` }}
        />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="flex flex-wrap gap-2">
      {Array.from({ length: goal }, (_, index) => (
        <motion.span
          key={index}
          initial={false}
          animate={{
            scale: index < count ? 1 : 0.85,
            backgroundColor: index < count ? "#ff762f" : "rgba(23,61,43,0.08)",
          }}
          transition={{
            type: "spring",
            stiffness: 420,
            damping: 24,
            delay: index < count ? index * 0.03 : 0,
          }}
          className="grid size-9 place-items-center rounded-full"
        >
          {index < count ? <Check className="size-4 text-leaf" /> : null}
        </motion.span>
      ))}
    </div>
  );
};
