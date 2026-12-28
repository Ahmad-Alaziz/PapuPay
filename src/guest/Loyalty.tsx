import { CardSkeleton } from "./GuestSkeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "papu-guest-motion/react";
import { ArrowRight, Check, Gift, MoreHorizontal, RefreshCw, WalletCards } from "papu-guest-icons";
import { describeRuleItems } from "@/merchant/loyalty-summary";
import type { PublishedLoyaltyRules } from "@/merchant/loyalty-rules";
import type { Language } from "./catalog";
import { copy } from "./copy";
import { GuestMotion } from "./GuestMotion";
import { SweetoCardFace, SweetoMemberCard } from "./SweetoCard";
import { guestRoute } from "./route";
import { observeStampBalance } from "./stampObservation";
import {
  guestRequest,
  GuestRequestError,
  isGuestServiceUnavailable,
  type LoyaltyCard,
} from "./api";
import { GuestLink, useVenue } from "./VenueContext";
import { SaveCard } from "./SaveCard";
import { AppleWalletLink, GoogleWalletButton } from "./WalletActions";
import {
  canOpenAppleWallet,
  readWalletAvailability,
  type WalletAvailability,
} from "./walletAvailability";
import "./wallet.css";
import "./loyalty-card.css";

interface CardResponse {
  card: LoyaltyCard | null;
}
type CodeRenderer = (typeof import("./QRCode"))["QRCode"];
// Keep creation shared when the guest closes and reopens the sheet mid-request.
const pendingJoins = new Map<string, Promise<CardResponse>>();
const joinCard = (cardPath: string, version: number) => {
  const pending = pendingJoins.get(cardPath);
  if (pending) return pending;
  const request = guestRequest<CardResponse>(cardPath + "?version=" + version, {
    method: "POST",
  }).finally(() => {
    pendingJoins.delete(cardPath);
  });
  pendingJoins.set(cardPath, request);
  return request;
};
const cardLinks = {
  ar: {
    rules: "شروط البطاقة",
    nextExpiry: (date: string) => `تنتهي صلاحية أول ختم في ${date}`,
    offerChanged: "تغيّرت المكافأة أو شروطها. حدّث الصفحة وراجع الشروط قبل الانضمام.",
    alreadyJoined: "هل لديك بطاقة؟ اعرضها من المحفظة أو افتحها في المتصفح الذي أنشأتها فيه.",
    walletOptions: "خيارات المحفظة",
    title: "بطاقة الأختام",
    paperTitle: "بطاقة الأختام",
    checkout: "اعرض عند الصندوق",
    firstStamp: "اعرض هذا الرمز للحصول على أول ختم",
    claimReward: "اعرض هذا الرمز لاستلام مكافأتك",
    cardNumber: "رقم البطاقة",
    useNumber: "استخدم رقم البطاقة أدناه",
    rewardReady: "مكافأتك جاهزة",
    receipt: (n: number) => (n === 1 ? "حصلت على ختم." : `عدد الأختام الجديدة ${n}`),
    lastBalance: "آخر رصيد معروف",
    stale: "تعذّر تحديث رصيد الأختام. ما زال الرمز متاحاً.",
    nouns: { one: "ختم", few: "أختام", other: "ختمًا" },
    untilReward: (n: number, noun: string) =>
      n === 1
        ? "بقي ختم واحد للمكافأة"
        : n === 2
          ? "بقي ختمان للمكافأة"
          : `بقي للمكافأة ${n} ${noun}`,
    unavailable: "برنامج الولاء غير متاح مؤقتاً هنا.",
  },
  en: {
    rules: "Card rules",
    nextExpiry: (date: string) => `Next stamp expiry on ${date}`,
    offerChanged: "The offer has changed. Refresh to check the new terms before joining.",
    alreadyJoined:
      "Already have a card? Show it from your wallet or open it in the browser you used to join.",
    walletOptions: "Wallet options",
    title: "Stamp card",
    paperTitle: "Stamp card",
    checkout: "Show at the counter",
    firstStamp: "Show this code for your first stamp",
    claimReward: "Show this code to claim your reward",
    cardNumber: "Card number",
    useNumber: "Use the card number below",
    rewardReady: "Reward ready",
    receipt: (n: number) => (n === 1 ? "Stamp collected." : `${n} stamps collected.`),
    lastBalance: "Last known balance",
    stale: "Couldn’t refresh your stamps. Your code is still available.",
    nouns: { one: "stamp", few: "stamps", other: "stamps" },
    untilReward: (n: number, noun: string) => `${n} ${noun} to your reward`,
    unavailable: "Loyalty is temporarily unavailable at this venue.",
  },
  pl: {
    rules: "Zasady programu",
    nextExpiry: (date: string) => `Najbliższa pieczątka wygasa ${date}`,
    offerChanged: "Oferta się zmieniła. Odśwież stronę i sprawdź nowe zasady przed dołączeniem.",
    alreadyJoined:
      "Masz już kartę? Pokaż ją w portfelu lub otwórz w przeglądarce, w której powstała.",
    walletOptions: "Opcje portfela",
    title: "Karta gościa",
    paperTitle: "Karta na pieczątki",
    checkout: "Pokaż przy kasie",
    firstStamp: "Pokaż kod, by zebrać pierwszą pieczątkę",
    claimReward: "Pokaż kod, by odebrać nagrodę",
    cardNumber: "Numer karty",
    useNumber: "Podaj numer karty przy kasie",
    rewardReady: "Nagroda do odbioru",
    receipt: (n: number) => (n === 1 ? "Pieczątka dodana." : `Nowe pieczątki: ${n}.`),
    lastBalance: "Ostatni znany stan karty",
    stale: "Nie udało się odświeżyć pieczątek. Nadal możesz pokazać kod.",
    nouns: { one: "pieczątka", few: "pieczątki", other: "pieczątek" },
    untilReward: (n: number, noun: string) => `${n} ${noun} do nagrody`,
    unavailable: "Karty lojalnościowe są chwilowo niedostępne w tym lokalu.",
  },
  ru: {
    rules: "Правила программы",
    nextExpiry: (date: string) => `Срок ближайшей отметки истекает ${date}`,
    offerChanged: "Условия изменились. Обновите страницу и проверьте их перед созданием карты.",
    alreadyJoined:
      "Уже есть карта? Покажите её в кошельке или откройте в том же браузере, где вы её создали.",
    walletOptions: "Варианты сохранения",
    title: "Карта гостя",
    paperTitle: "Карта отметок",
    checkout: "Покажите на кассе",
    firstStamp: "Покажите код для первой отметки",
    claimReward: "Покажите код, чтобы забрать награду",
    cardNumber: "Номер карты",
    useNumber: "Назовите номер карты на кассе",
    rewardReady: "Награда готова",
    receipt: (n: number) => (n === 1 ? "Отметка получена." : `Новых отметок: ${n}.`),
    lastBalance: "При последнем обновлении",
    stale: "Не удалось обновить отметки. Код по-прежнему доступен.",
    nouns: { one: "отметка", few: "отметки", other: "отметок" },
    untilReward: (n: number, noun: string) => `Ещё ${n} ${noun} до награды`,
    unavailable: "Карты лояльности временно недоступны в этом заведении.",
  },
  uk: {
    rules: "Правила програми",
    nextExpiry: (date: string) => `Термін дії найближчого штампа спливає ${date}`,
    offerChanged: "Умови змінилися. Оновіть сторінку й перевірте їх перед створенням картки.",
    alreadyJoined:
      "Уже є картка? Покажіть її в гаманці або відкрийте в тому самому браузері, де ви її створили.",
    walletOptions: "Варіанти збереження",
    title: "Картка гостя",
    paperTitle: "Картка зі штампами",
    checkout: "Покажіть на касі",
    firstStamp: "Покажіть код, щоб отримати перший штамп",
    claimReward: "Покажіть код, щоб забрати винагороду",
    cardNumber: "Номер картки",
    useNumber: "Назвіть номер картки на касі",
    rewardReady: "Винагорода готова",
    receipt: (n: number) => (n === 1 ? "Ви отримали штамп." : `Нових штампів: ${n}.`),
    lastBalance: "Баланс на час останнього оновлення",
    stale: "Не вдалося оновити штампи. Код і далі доступний.",
    nouns: { one: "штамп", few: "штампи", other: "штампів" },
    untilReward: (n: number, noun: string) => `До винагороди ще ${n} ${noun}`,
    unavailable: "Картки лояльності тимчасово недоступні в цьому закладі.",
  },
};

const rewardProgress = (card: LoyaltyCard, language: Language) => {
  const labels = cardLinks[language];
  if (card.rewardAvailable) return labels.rewardReady;
  const remaining = Math.max(0, card.goal - card.stamps);
  const plural = new Intl.PluralRules(language).select(remaining);
  const noun = labels.nouns[plural === "one" || plural === "few" ? plural : "other"];
  return labels.untilReward(remaining, noun);
};

const PassIdentity = ({ name, logo }: { name: string; logo?: string }) => {
  return logo ? (
    <img className="papu-pass-identity" src={logo} alt={name} />
  ) : (
    <span className="papu-pass-identity">{name}</span>
  );
};

const CardTerms = ({
  rules,
  language,
  expiresAt,
}: {
  rules: PublishedLoyaltyRules;
  language: Language;
  expiresAt?: string | null;
}) => {
  const labels = cardLinks[language];
  const [offer, earning, ...terms] = describeRuleItems(rules, language);
  return (
    <div className="guest-card-rules">
      <strong>{offer.text}</strong>
      <span>{earning.text}</span>
      {expiresAt && (
        <time dateTime={expiresAt}>
          {labels.nextExpiry(
            new Date(expiresAt).toLocaleDateString(language, { dateStyle: "medium" }),
          )}
        </time>
      )}
      <details>
        <summary>{labels.rules}</summary>
        <ul>
          <li>{copy[language].showCode}</li>
          {terms.map(({ text }) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </details>
    </div>
  );
};

const CardSummary = ({ card, language }: { card: LoyaltyCard; language: Language }) => {
  const [visits, rewards] = {
    pl: ["Wizyty", "Nagrody do odbioru"],
    ar: ["الزيارات", "مكافآت جاهزة"],
    en: ["Visits", "Rewards ready"],
    ru: ["Визиты", "Доступные награды"],
    uk: ["Візити", "Доступні нагороди"],
  }[language];
  return (
    <dl className="guest-card-summary">
      <div>
        <dt>{visits}</dt>
        <dd>{card.visits}</dd>
      </div>
      <div>
        <dt>{rewards}</dt>
        <dd>{card.rewardsAvailable ?? Number(card.rewardAvailable)}</dd>
      </div>
    </dl>
  );
};
export const Loyalty = ({ language }: { language: Language }) => {
  const { venue, apiBase } = useVenue();
  const useFlipCard = venue.id === "sweeto" || venue.features?.loyalty === true;
  // The programme set up in the dashboard; cards report their own goal once issued.
  const program = venue.loyalty;
  const cardPath = `${apiBase}/loyalty/card`;
  const [card, setCard] = useState<LoyaltyCard | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "unavailable" | "changed">(
    "loading",
  );
  const [QRCode, setQRCode] = useState<CodeRenderer | "loading" | "unavailable">("loading");
  const [qrAttempt, setQrAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [receipt, setReceipt] = useState<{ count: number; key: string } | null>(null);
  const [earnedRevision, setEarnedRevision] = useState("");
  const [wallet, setWallet] = useState<{
    path: string;
    code: string;
    pass: WalletAvailability;
  }>();
  const current = useRef<LoyaltyCard | null>(null);
  const request = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const focusCreatedCard = useRef(false);
  const t = copy[language];
  const labels = cardLinks[language];
  const cardCode = card?.code;
  const walletPass =
    !error && wallet?.path === apiBase && wallet.code === cardCode ? wallet.pass : null;
  const appleDevice = canOpenAppleWallet(navigator.userAgent);
  const googleReady = walletPass?.googleStatus === "ready";
  const androidFallback =
    /Android/i.test(navigator.userAgent) && !googleReady && (walletPass || error);
  const applePass =
    appleDevice || (!googleReady && !/Android/i.test(navigator.userAgent))
      ? walletPass?.passUrl
      : null;
  const walletIssue = walletPass?.status === "error" || walletPass?.googleStatus === "error";
  const hasOtherWallet = Boolean(walletPass?.passUrl && googleReady);
  const focusHeading = useCallback((heading: HTMLHeadingElement | null) => {
    if (heading && focusCreatedCard.current) {
      focusCreatedCard.current = false;
      heading.focus();
    }
  }, []);
  // Start the encoder alongside the card request so a confirmed card can scan immediately.
  useEffect(() => {
    let active = true;
    void import("./QRCode").then(
      ({ QRCode: Code }) => {
        if (active) setQRCode(() => Code);
      },
      () => {
        if (active) setQRCode("unavailable");
      },
    );
    return () => {
      active = false;
    };
  }, [qrAttempt]);
  const load = useCallback(
    async (silent = false) => {
      if (silent && pending.current) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      const id = ++request.current;
      if (!silent) setRefreshing(true);
      try {
        const { card: next } = await (pendingJoins.get(cardPath) ??
          guestRequest<CardResponse>(cardPath, { signal: controller.signal }));
        if (id !== request.current) return;
        const previous = current.current;
        const isVisibleRequest = () => id === request.current && !document.hidden;
        if (useFlipCard && !isVisibleRequest()) return;
        const observation = useFlipCard
          ? await observeStampBalance(apiBase, next, isVisibleRequest)
          : null;
        if (id !== request.current || (useFlipCard && document.hidden)) return;
        if (observation?.kind === "stale" && next) {
          // Keep the newer confirmed balance and the server-supplied scannable QR.
          const { goal, visits, stamps, stampsEarned } = observation.previous;
          const last = {
            ...next,
            stamps,
            stampsEarned,
            visits,
            goal,
            rewardAvailable: stamps === goal,
          };
          current.current = last;
          setCard(last);
          setStatus("ready");
          setError(true);
          setReceipt(null);
          return;
        }
        const gained = useFlipCard
          ? observation?.kind === "earned"
            ? observation.count
            : 0
          : next &&
              previous?.code === next.code &&
              next.stamps > previous.stamps &&
              next.visits > previous.visits
            ? 1
            : 0;
        if (gained && next) {
          setReceipt({
            count: gained,
            key: next.visits + "-" + next.updatedAt,
          });
          setEarnedRevision(next.code + "-" + next.updatedAt);
        } else if (
          !next ||
          next.checkout !== previous?.checkout ||
          next.stamps !== previous.stamps
        ) {
          setReceipt(null);
        }
        current.current = next;
        setCard(next);
        setStatus(!next && !program ? "unavailable" : "ready");
        setError(false);
      } catch (failure) {
        if (id === request.current && !controller.signal.aborted) {
          if (current.current) {
            setReceipt(null);
            setError(true);
          } else if (!silent)
            setStatus(isGuestServiceUnavailable(failure) ? "unavailable" : "error");
        }
      } finally {
        if (pending.current === controller) pending.current = null;
        if (id === request.current) setRefreshing(false);
      }
    },
    [apiBase, cardPath, useFlipCard, program],
  );
  useEffect(() => {
    current.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCard(null);
    setStatus("loading");
    setReceipt(null);
    setSaving(false);
    setError(false);
    void load();
    const poll = () => {
      if (current.current && !document.hidden) void load(true);
    };
    const visibilityChanged = () => {
      if (document.hidden && useFlipCard) {
        setReceipt(null);
      } else if (!document.hidden && (useFlipCard || current.current)) void load();
    };
    document.addEventListener("visibilitychange", visibilityChanged);
    const id = window.setInterval(poll, 3000);
    return () => {
      request.current += 1;
      pending.current?.abort();
      pending.current = null;
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.clearInterval(id);
    };
  }, [useFlipCard, load]);
  useEffect(() => {
    if (!cardCode) return;
    const controller = new AbortController();
    void guestRequest<unknown>(`${apiBase}/loyalty/wallet`, {
      signal: controller.signal,
    })
      .then((pass) => {
        if (!controller.signal.aborted) {
          setWallet({
            path: apiBase,
            code: cardCode,
            pass: readWalletAvailability(pass, apiBase),
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setWallet({
            path: apiBase,
            code: cardCode,
            pass: readWalletAvailability(null, apiBase),
          });
        }
      });
    return () => controller.abort();
  }, [apiBase, cardCode]);
  useEffect(() => {
    if (!receipt) return;
    const id = window.setTimeout(() => {
      setReceipt(null);
    }, 4200);
    return () => window.clearTimeout(id);
  }, [receipt]);
  const join = async () => {
    if (!program) return;
    const id = ++request.current;
    setSaving(true);
    setError(false);
    try {
      const { card: created } = await joinCard(cardPath, program.version);
      if (id !== request.current) return;
      if (!created) throw new Error("Missing card");
      if (useFlipCard) {
        await observeStampBalance(
          apiBase,
          created,
          () => id === request.current && !document.hidden,
        );
        if (id !== request.current) return;
      }
      current.current = created;
      focusCreatedCard.current = true;
      setCard(created);
    } catch (failure) {
      if (id === request.current) {
        if (failure instanceof GuestRequestError && failure.status === 409) setStatus("changed");
        else if (isGuestServiceUnavailable(failure)) setStatus("unavailable");
        else setError(true);
      }
    } finally {
      if (id === request.current) setSaving(false);
    }
  };
  const qr =
    card &&
    (typeof QRCode === "function" ? (
      <QRCode value={card.checkout} label={t.qr} />
    ) : (
      <span role="status">{QRCode === "unavailable" ? labels.useNumber : t.loadingCode}</span>
    ));
  const cardMeta = (
    <div className="sweeto-card-meta">
      <span
        role="status"
        aria-atomic="true"
        className={useFlipCard && !error && receipt ? "papu-stamp-receipt" : undefined}
      >
        {useFlipCard && !error && receipt && <GuestMotion playKey={receipt.key} />}
        {error
          ? labels.stale
          : receipt
            ? useFlipCard
              ? labels.receipt(receipt.count)
              : t.stampAdded
            : t.cardSaved}
      </span>
      {(!useFlipCard || error || QRCode === "unavailable") && (
        <button
          className="sweeto-refresh"
          type="button"
          disabled={refreshing}
          onClick={() => {
            if (QRCode === "unavailable") setQrAttempt((attempt) => attempt + 1);
            void load();
          }}
        >
          <RefreshCw size={15} className={refreshing ? "sweeto-spinning" : ""} />
          {t.refresh}
        </button>
      )}
    </div>
  );
  return (
    <section
      className="sweeto-loyalty papu-loyalty"
      data-papu-paper={useFlipCard || undefined}
      aria-labelledby={
        useFlipCard && status === "loading" && !card ? undefined : "papu-loyalty-title"
      }
      aria-label={useFlipCard && status === "loading" && !card ? labels.paperTitle : undefined}
    >
      {useFlipCard && status === "loading" && !card ? (
        <div role="status">
          <span className="sweeto-sr-only">{t.loading}</span>
          <CardSkeleton />
        </div>
      ) : card ? (
        <div key="card">
          <div
            className={useFlipCard ? "sweeto-card-page" : "papu-member-pass"}
            data-reward={(!error && card.rewardAvailable) || undefined}
          >
            {useFlipCard ? (
              <>
                <h2
                  className="guest-card-title"
                  id="papu-loyalty-title"
                  tabIndex={-1}
                  ref={focusHeading}
                >
                  {labels.paperTitle}
                </h2>
                <SweetoMemberCard
                  key={card.code}
                  language={language}
                  stamps={card.stamps}
                  goal={card.goal}
                  code={card.code}
                  qr={qr}
                  stale={error}
                  earnedRevision={earnedRevision}
                  earnedKey={error ? undefined : receipt?.key}
                  initiallyAtCounter={guestRoute(location.pathname).placement === "counter"}
                />
                {(receipt || error || QRCode === "unavailable") && cardMeta}
                {!error && <CardSummary language={language} card={card} />}
              </>
            ) : (
              <>
                <header className="papu-pass-heading">
                  <PassIdentity name={venue.name} logo={venue.logoWhiteUrl ?? undefined} />
                  <h2 id="papu-loyalty-title" tabIndex={-1} ref={focusHeading}>
                    {labels.checkout}
                  </h2>
                </header>
                <div className="papu-checkout-stub">
                  {!error && (card.rewardAvailable || card.visits === 0) && (
                    <p className="papu-checkout-prompt">
                      {card.rewardAvailable ? labels.claimReward : labels.firstStamp}
                    </p>
                  )}
                  <div
                    className="papu-qr-mount"
                    data-unavailable={QRCode === "unavailable" || undefined}
                  >
                    {qr}
                  </div>
                  <p className="papu-checkout-number">
                    <span>{labels.cardNumber}</span> <code dir="ltr">{card.code}</code>
                  </p>
                </div>
                <div
                  className="papu-member-face"
                  data-reward={(!error && card.rewardAvailable) || undefined}
                >
                  <div className="papu-stamp-count" role="status" aria-atomic="true">
                    <strong>{error ? labels.lastBalance : rewardProgress(card, language)}</strong>
                    <span className="papu-earned-total">
                      {`${card.stamps} ${t.from} ${card.goal}`}
                      <span className="sweeto-sr-only">{` ${t.progress}`}</span>
                    </span>
                  </div>
                  <ol className="papu-member-stamps" aria-hidden="true">
                    {Array.from({ length: card.goal }, (_, i) => {
                      const earned = i < card.stamps;
                      const newest = !!receipt && i === Math.min(card.stamps, card.goal) - 1;
                      return (
                        <li
                          key={`${i}-${earned}`}
                          className={earned ? "earned" : ""}
                          data-fresh={newest || undefined}
                        >
                          {earned ? (
                            <GuestMotion playKey={newest ? receipt.key : undefined} />
                          ) : i === card.goal - 1 ? (
                            <Gift size={18} strokeWidth={1.7} />
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </>
            )}
            {card.rules && (
              <CardTerms
                rules={card.rules}
                language={language}
                expiresAt={error ? null : card.stampsExpireAt}
              />
            )}
            {androidFallback && (
              <SaveCard
                key={card.checkout}
                language={language}
                name={venue.name}
                code={card.code}
                checkout={card.checkout}
              />
            )}
            {!androidFallback && (applePass || googleReady || walletIssue) && (
              <div className="papu-loyalty-wallet">
                {applePass ? (
                  <AppleWalletLink
                    language={language}
                    passUrl={applePass}
                    supported={appleDevice}
                  />
                ) : googleReady ? (
                  <GoogleWalletButton
                    key={card.checkout}
                    apiBase={apiBase}
                    language={language}
                    fallback={
                      <SaveCard
                        language={language}
                        name={venue.name}
                        code={card.code}
                        checkout={card.checkout}
                      />
                    }
                  />
                ) : (
                  <GuestLink className="papu-loyalty-save" view="wallet">
                    <span>{labels.walletOptions}</span>
                    <WalletCards size={17} aria-hidden="true" />
                  </GuestLink>
                )}
                {hasOtherWallet && (
                  <GuestLink className="papu-other-wallets" view="wallet">
                    <MoreHorizontal size={20} aria-hidden="true" />
                    <span className="sweeto-sr-only">{labels.walletOptions}</span>
                  </GuestLink>
                )}
              </div>
            )}
          </div>
          {!useFlipCard && cardMeta}
        </div>
      ) : (
        <div key="join">
          <div
            className={useFlipCard && status === "ready" ? "sweeto-card-page" : "papu-member-pass"}
          >
            {useFlipCard && status === "ready" && program ? (
              <>
                <h2 className="guest-card-title" id="papu-loyalty-title">
                  {labels.paperTitle}
                </h2>
                <SweetoCardFace
                  language={language}
                  goal={program.stampsRequired}
                  stamps={0}
                  unissued
                />
              </>
            ) : (
              <header className="papu-pass-heading">
                {useFlipCard ? (
                  <span className="papu-pass-identity">{venue.name}</span>
                ) : (
                  <PassIdentity name={venue.name} logo={venue.logoWhiteUrl ?? undefined} />
                )}
                <h2 id="papu-loyalty-title">
                  {useFlipCard
                    ? labels.paperTitle
                    : status === "ready"
                      ? t.joinIntro
                      : labels.title}
                </h2>
              </header>
            )}
            {status === "ready" && program && (
              <>
                {!useFlipCard && (
                  <div className="papu-join-illustration" aria-hidden="true">
                    <ol className="papu-member-stamps">
                      {Array.from({ length: Math.max(0, program.stampsRequired - 1) }, (_, i) => (
                        <li key={i} />
                      ))}
                      <li>
                        <Gift size={18} strokeWidth={1.7} />
                      </li>
                    </ol>
                  </div>
                )}
                <div className="papu-join-actions">
                  <CardTerms rules={program} language={language} />
                  <motion.button
                    className="sweeto-button sweeto-join"
                    type="button"
                    disabled={saving}
                    onClick={() => void join()}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span aria-live="polite">{saving ? t.creating : t.join}</span>
                    <span className="papu-action-arrow" aria-hidden="true">
                      <ArrowRight size={17} />
                    </span>
                  </motion.button>
                  <p className="sweeto-no-account">
                    <Check size={15} aria-hidden="true" />
                    {t.noAccount}
                  </p>
                </div>
              </>
            )}
            {status === "loading" && (
              <p role="status" className="sweeto-loading">
                {t.loading}
              </p>
            )}
            {(status === "error" || status === "unavailable" || status === "changed") && (
              <div className="papu-join-actions">
                <p className="sweeto-error" role="alert">
                  {status === "changed"
                    ? labels.offerChanged
                    : status === "unavailable"
                      ? labels.unavailable
                      : t.connection}
                </p>
                <button
                  className="sweeto-button sweeto-join"
                  type="button"
                  disabled={refreshing}
                  onClick={() => (status === "error" ? void load() : location.reload())}
                >
                  {status === "error" ? t.retry : t.refresh}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {!card && status === "ready" && <p className="sweeto-card-terms">{labels.alreadyJoined}</p>}
      {card && !card.rules && <p className="sweeto-card-terms">{t.terms}</p>}
      {error && !card && status === "ready" && (
        <p className="sweeto-error" role="alert">
          {t.connection}
        </p>
      )}
    </section>
  );
};
