"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Camera,
  Keyboard,
  WifiOff,
  Check,
  Gift,
  LoaderCircle,
  Minus,
  Plus,
  ScanLine,
  Undo2,
  X,
} from "lucide-react";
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
import { normalizeCardCode, shortCodePattern } from "@/merchant/counter";
import type { CounterCard } from "@/merchant/cards/store";
import { intlLocale } from "@/merchant/i18n/config";
import { parseAmountMinor, stampsForPurchase } from "@/merchant/loyalty-rules";
import { cn } from "@/lib/utils";
import { useDictionary } from "./dictionary-context";
import { fieldInputClass } from "./form-fields";
import { formatMoney } from "./loyalty-views";
import { QrScanner } from "./qr-scanner";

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
  const [camera, setCamera] = useState(true);
  const [online, setOnline] = useState(true);
  const [warm, setWarm] = useState(true);
  const busy = useRef(false);
  const manualInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  const [presented, setPresented] = useState<string | null>(null);
  const [card, setCard] = useState<CounterCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [looking, startLooking] = useTransition();
  const [manual, setManual] = useState("");

  const code = normalizeCardCode(manual);
  const valid = shortCodePattern.test(code);
  const lookUp = (value: string) => {
    if (busy.current || !online || presented) return;
    busy.current = true;
    setError(null);
    setDone(null);
    setPresented(value);
    startLooking(async () => {
      const result = await lookupCard(venueId, value).catch(() => ({
        ok: false as const,
        error: "failed" as const,
      }));
      busy.current = false;
      if (result.ok) {
        setCard(result.card);
        setManual("");
      } else {
        setWarm(true);
        setPresented(null);
        setError(copy.errors[result.error]);
      }
    });
  };

  // Release the camera if staff spend longer than a normal transaction on a card.
  useEffect(() => {
    if (!presented) return;
    const timeout = setTimeout(() => setWarm(false), 20000);
    return () => clearTimeout(timeout);
  }, [presented]);

  const close = () => {
    setManual("");
    setWarm(true);
    setPresented(null);
    setCard(null);
    setDone(null);
    setError(null);
  };

  const scanning = !presented;
  return (
    <div className="mx-auto grid w-full max-w-lg gap-4">
      {!online && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl bg-destructive/10 p-4 text-sm font-semibold text-destructive"
        >
          <WifiOff className="size-5 shrink-0" aria-hidden />
          {copy.offline}
        </div>
      )}
      <div className={cn("grid gap-4", !scanning && "hidden")}>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-leaf/7 p-1">
          {[true, false].map((mode) => {
            const Icon = mode ? Camera : Keyboard;
            return (
              <button
                key={String(mode)}
                type="button"
                aria-pressed={camera === mode}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-full px-2 text-sm font-bold outline-none focus-visible:outline-2 focus-visible:outline-leaf",
                  camera === mode ? "bg-leaf text-cream shadow-sm" : "text-leaf",
                )}
                onClick={() => {
                  setCamera(mode);
                  setError(null);
                  setManual("");
                  if (!mode) manualInput.current?.focus();
                }}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {mode ? copy.cameraMode : copy.manualMode}
              </button>
            );
          })}
        </div>
        <div className={cn((!camera || !online) && "hidden")}>
          <QrScanner
            enabled={online && camera && warm}
            active={scanning && !looking && !manual}
            onCode={lookUp}
            labels={copy}
          />
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        )}
        <form
          className="grid gap-2 rounded-2xl border border-border bg-card p-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (valid) lookUp(code);
          }}
        >
          <label htmlFor="counter-code" className="text-sm font-semibold text-leaf">
            {copy.manualLabel}
          </label>
          <div className="flex gap-2">
            <Input
              ref={manualInput}
              id="counter-code"
              dir="ltr"
              value={manual}
              onChange={(event) => {
                setManual(event.target.value.toUpperCase());
                setError(null);
              }}
              placeholder="7KQ2 MX9P"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={12}
              aria-invalid={Boolean(manual && !/^[2-9A-HJ-NP-Z]{0,8}$/.test(code))}
              className={cn(
                fieldInputClass,
                "min-w-0 flex-1 font-mono text-base tracking-[0.12em] uppercase",
              )}
            />
            <Button
              type="submit"
              size="lg"
              variant="primary"
              className="h-12 px-4"
              disabled={looking || !online || !valid}
            >
              {copy.find}
            </Button>
          </div>
        </form>
        <details className="text-sm text-muted-foreground [&_summary]:cursor-pointer">
          <summary className="py-2 font-semibold text-leaf">{copy.pin}</summary>
          {copy.pinHint}
        </details>
      </div>
      {presented &&
        (card ? (
          <CardPanel
            key={card.checkout}
            venueId={venueId}
            presented={presented}
            card={card}
            canUndo={canUndo}
            online={online}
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
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              {copy.looking}
            </span>
          </div>
        ))}
    </div>
  );
};

interface CardPanelProps {
  online: boolean;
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
  online,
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
  const actionId = useRef<string | null>(null);
  const submitting = useRef(false);
  const [confirm, setConfirm] = useState<"redeem" | "stamp" | null>(null);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const waiting = pending || Boolean(retry);
  const [stale, setStale] = useState(false);
  const blocked = waiting || !online || stale;
  const hasReward = balance.rewardsAvailable > 0;
  useEffect(() => {
    if (!done || waiting || confirm || undoing || hasReward) return;
    const timer = setTimeout(onClose, done.tone === "undo" ? 4000 : 2600);
    return () => clearTimeout(timer);
  }, [done, waiting, confirm, undoing, hasReward, onClose]);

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
    if (submitting.current || !navigator.onLine) return;
    submitting.current = true;
    setError(null);
    setRetry(null);
    startTransition(async () => {
      let result;
      try {
        result = await cardAction(
          venueId,
          presented,
          (actionId.current ??= crypto.randomUUID()),
          input,
          card.history[0]?.id ?? null,
        );
      } catch {
        // No answer: keep the same action ID, so retrying can't count twice.
        setUndoing(null);
        setRetry(() => () => run(input, outcome));
        return;
      } finally {
        submitting.current = false;
      }
      if (!result.ok && result.error === "failed") {
        setUndoing(null);
        setRetry(() => () => run(input, outcome));
        return;
      }
      if (!result.ok) {
        setUndoing(null);
        if (result.error === "card_changed") setStale(true);
        setError(copy.errors[result.error as CounterError] ?? copy.errors.failed);
        actionId.current = null;
        return;
      }
      actionId.current = null;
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

  const canStamp =
    stamps > 0 && (!rules.requireReceipt || receipt.trim().length >= 2) && !blocked && !done;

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
          disabled={waiting}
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

        {retry && (
          <div role="alert" className="grid gap-3 rounded-2xl bg-secondary p-4 text-sm">
            {copy.uncertain}
            <Button type="button" variant="leaf" disabled={!online || pending} onClick={retry}>
              {copy.retryAction}
            </Button>
          </div>
        )}
        {!stale && hasReward && done?.tone !== "reward" ? (
          <Button
            type="button"
            size="xl"
            variant="leaf"
            disabled={blocked}
            onClick={() => setConfirm("redeem")}
          >
            <Gift data-icon="inline-start" aria-hidden="true" />
            {copy.giveReward}
          </Button>
        ) : null}

        {!stale && !done && !retry && (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canStamp) return;
              if (
                card.history.some(
                  (event) =>
                    event.kind === "STAMP" &&
                    !event.reversed &&
                    Date.now() - Date.parse(event.createdAt) < 30000,
                )
              )
                setConfirm("stamp");
              else stamp();
            }}
          >
            {rules.earnMethod === "PER_ITEM" ? (
              <div className="grid gap-2">
                <span id="counter-items" className="text-sm font-semibold text-leaf">
                  {copy.itemsLabel}
                </span>
                <div
                  role="group"
                  aria-labelledby="counter-items"
                  className="flex items-center gap-3"
                >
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
                <LoaderCircle
                  data-icon="inline-start"
                  aria-hidden="true"
                  className="animate-spin"
                />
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
        )}

        <Button
          type="button"
          variant={done ? "primary" : "outline"}
          size="lg"
          disabled={waiting}
          onClick={onClose}
        >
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
                    disabled={blocked}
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
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "redeem" ? copy.confirmReward : copy.recentStamp}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "redeem" ? copy.reward(reward) : copy.checkPurchase} ·{" "}
              <bdi>{formatCode(card.code)}</bdi>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
            <AlertDialogAction
              disabled={blocked}
              onClick={() => {
                if (confirm === "redeem")
                  run({ kind: "redeem" }, () => ({ message: copy.redeemed, tone: "reward" }));
                else if (confirm === "stamp") stamp();
              }}
            >
              {confirm === "redeem" ? copy.giveReward : copy.stampMany(stamps)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
              disabled={blocked || (undoing?.reason.trim().length ?? 0) < 3}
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
