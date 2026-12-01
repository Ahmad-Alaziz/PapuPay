import { useEffect, useState } from "react";
import { ArrowRight, Check, RefreshCw, RotateCcw, WalletCards } from "papu-guest-icons";
import type { Language } from "./catalog";
import { copy } from "./copy";
import { GuestLink, useVenue } from "./VenueContext";
import { AppleWalletLink, GoogleWalletButton } from "./WalletActions";
import { canOpenAppleWallet } from "./walletAvailability";
import type { LoyaltyCardState } from "./useLoyaltyCard";
import type { LoyaltyCard } from "./api";
import "./wallet.css";
import "./card-back.css";

type CodeRenderer = (typeof import("./QRCode"))["QRCode"];

const labels = {
  en: {
    flipBack: "Show the stamps",
    checkout: "Show at the counter",
    firstStamp: "Show this code for your first stamp",
    claimReward: "Show this code to claim your reward",
    cardNumber: "Card number",
    useNumber: "Use the card number below",
    rewardReady: "Reward ready",
    receipt: (n: number) => (n === 1 ? "Stamp collected." : `${n} stamps collected.`),
    stale: "Couldn’t refresh your stamps. Your code still works.",
    nouns: { one: "stamp", few: "stamps", other: "stamps" },
    untilReward: (n: number, noun: string) => `${n} ${noun} to your reward`,
    walletOptions: "Wallet options",
    unavailable: "Loyalty is temporarily unavailable at this venue.",
  },
  pl: {
    flipBack: "Pokaż pieczątki",
    checkout: "Pokaż przy kasie",
    firstStamp: "Pokaż kod, by zebrać pierwszą pieczątkę",
    claimReward: "Pokaż kod, by odebrać nagrodę",
    cardNumber: "Numer karty",
    useNumber: "Podaj numer karty przy kasie",
    rewardReady: "Nagroda do odbioru",
    receipt: (n: number) => (n === 1 ? "Pieczątka dodana." : `Nowe pieczątki: ${n}.`),
    stale: "Nie udało się odświeżyć pieczątek. Kod nadal działa.",
    nouns: { one: "pieczątka", few: "pieczątki", other: "pieczątek" },
    untilReward: (n: number, noun: string) => `${n} ${noun} do nagrody`,
    walletOptions: "Opcje portfela",
    unavailable: "Karty lojalnościowe są chwilowo niedostępne w tym lokalu.",
  },
  ru: {
    flipBack: "Показать отметки",
    checkout: "Покажите на кассе",
    firstStamp: "Покажите код для первой отметки",
    claimReward: "Покажите код, чтобы забрать награду",
    cardNumber: "Номер карты",
    useNumber: "Назовите номер карты на кассе",
    rewardReady: "Награда готова",
    receipt: (n: number) => (n === 1 ? "Отметка получена." : `Новых отметок: ${n}.`),
    stale: "Не удалось обновить отметки. Код по-прежнему работает.",
    nouns: { one: "отметка", few: "отметки", other: "отметок" },
    untilReward: (n: number, noun: string) => `Ещё ${n} ${noun} до награды`,
    walletOptions: "Варианты сохранения",
    unavailable: "Карты лояльности временно недоступны в этом заведении.",
  },
  uk: {
    flipBack: "Показати штампи",
    checkout: "Покажіть на касі",
    firstStamp: "Покажіть код, щоб отримати перший штамп",
    claimReward: "Покажіть код, щоб забрати винагороду",
    cardNumber: "Номер картки",
    useNumber: "Назвіть номер картки на касі",
    rewardReady: "Винагорода готова",
    receipt: (n: number) => (n === 1 ? "Ви отримали штамп." : `Нових штампів: ${n}.`),
    stale: "Не вдалося оновити штампи. Код і далі працює.",
    nouns: { one: "штамп", few: "штампи", other: "штампів" },
    untilReward: (n: number, noun: string) => `До винагороди ще ${n} ${noun}`,
    walletOptions: "Варіанти збереження",
    unavailable: "Картки лояльності тимчасово недоступні в цьому закладі.",
  },
};

const rewardProgress = (card: LoyaltyCard, language: Language) => {
  const text = labels[language];
  if (card.rewardAvailable) return text.rewardReady;
  const remaining = Math.max(0, card.goal - card.stamps);
  const plural = new Intl.PluralRules(language).select(remaining);
  const noun = text.nouns[plural === "one" || plural === "few" ? plural : "other"];
  return text.untilReward(remaining, noun);
};

export interface CardBackProps {
  language: Language;
  state: LoyaltyCardState;
  /** Turns the card back over to its stamps. */
  onFlipBack: () => void;
}

/** The back of the home screen's loyalty card: the code to show at the counter. */
export const CardBack = ({ language, state, onFlipBack }: CardBackProps) => {
  const { venue, apiBase } = useVenue();
  const t = copy[language];
  const text = labels[language];
  const { card, status, stale, receipt, refreshing, joining, wallet } = state;
  const [QRCode, setQRCode] = useState<CodeRenderer | "loading" | "unavailable">("loading");
  const [qrAttempt, setQrAttempt] = useState(0);

  // The encoder loads with the card, so a new card can be scanned straight away.
  useEffect(() => {
    let active = true;
    void import("./QRCode").then(
      ({ QRCode: Code }) => active && setQRCode(() => Code),
      () => active && setQRCode("unavailable"),
    );
    return () => {
      active = false;
    };
  }, [qrAttempt]);

  const appleDevice = canOpenAppleWallet(navigator.userAgent);
  const googleReady = wallet?.googleStatus === "ready";
  const walletIssue = wallet?.status === "error" || wallet?.googleStatus === "error";

  const flipButton = (
    <button className="cb-flip" type="button" onClick={onFlipBack} aria-label={text.flipBack}>
      <RotateCcw size={17} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );

  if (!card) {
    const failed = status === "error" || status === "unavailable";
    return (
      <section className="cb" aria-labelledby="cb-title">
        <header className="cb-head">
          <h2 id="cb-title" tabIndex={-1}>
            {t.joinIntro}
          </h2>
          {flipButton}
        </header>
        {status === "loading" && <p className="cb-note">{t.loading}</p>}
        {status === "ready" && (
          <>
            <p className="cb-lead">{t.joinText}</p>
            <button
              className="cb-primary"
              type="button"
              disabled={joining}
              onClick={() => void state.join()}
            >
              <span aria-live="polite">{joining ? t.creating : t.join}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <p className="cb-note">
              <Check size={14} aria-hidden="true" />
              {t.noAccount}
            </p>
            {stale && (
              <p className="cb-error" role="alert">
                {t.connection}
              </p>
            )}
          </>
        )}
        {failed && (
          <>
            <p className="cb-error" role="alert">
              {status === "unavailable" ? text.unavailable : t.connection}
            </p>
            <button
              className="cb-primary"
              type="button"
              disabled={refreshing}
              onClick={state.reload}
            >
              {t.retry}
            </button>
          </>
        )}
        <p className="cb-terms">{t.terms}</p>
      </section>
    );
  }

  return (
    <section className="cb" aria-labelledby="cb-title">
      <header className="cb-head">
        <h2 id="cb-title" tabIndex={-1}>
          {text.checkout}
        </h2>
        {flipButton}
      </header>
      {!stale && (card.rewardAvailable || card.visits === 0) && (
        <p className="cb-lead">{card.rewardAvailable ? text.claimReward : text.firstStamp}</p>
      )}
      <div className="cb-code" data-unavailable={QRCode === "unavailable" || undefined}>
        {typeof QRCode === "function" ? (
          <QRCode value={card.checkout} label={t.qr} />
        ) : (
          <span role="status">{QRCode === "unavailable" ? text.useNumber : t.loadingCode}</span>
        )}
      </div>
      <p className="cb-number">
        <span>{text.cardNumber}</span> <code dir="ltr">{card.code}</code>
      </p>
      <p className="guest-sr-only" role="status" aria-atomic="true">
        {stale ? text.stale : rewardProgress(card, language)}
      </p>
      {(wallet?.passUrl || googleReady || walletIssue) && (
        <div className="cb-wallets">
          {wallet?.passUrl && (
            <AppleWalletLink language={language} passUrl={wallet.passUrl} supported={appleDevice} />
          )}
          {googleReady && apiBase && (
            <GoogleWalletButton key={card.checkout} apiBase={apiBase} language={language} />
          )}
          {!wallet?.passUrl && !googleReady && (
            <GuestLink className="cb-wallet-options" view="wallet">
              <WalletCards size={17} aria-hidden="true" />
              <span>{text.walletOptions}</span>
            </GuestLink>
          )}
        </div>
      )}
      <div className="cb-meta">
        <span role="status" aria-atomic="true">
          {stale ? text.stale : receipt ? text.receipt(receipt.count) : venue.name}
        </span>
        <button
          className="cb-refresh"
          type="button"
          disabled={refreshing}
          aria-label={t.refresh}
          onClick={() => {
            if (QRCode === "unavailable") setQrAttempt((attempt) => attempt + 1);
            state.reload();
          }}
        >
          <RefreshCw size={15} className={refreshing ? "guest-spinning" : ""} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
