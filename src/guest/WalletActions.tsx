import { ArrowDownToLine } from "papu-guest-icons";
import { useEffect, useRef, useState } from "react";
import { guestRequest } from "./api";
import type { Language } from "./catalog";
import { readGoogleSaveURL } from "./walletAvailability";

const appleBadgeLanguages = (process.env.NEXT_PUBLIC_APPLE_WALLET_BADGES ?? "").split(",");

const copy = {
  en: {
    apple: "Add to Apple Wallet",
    appleDownload: "Download Apple Wallet pass",
    google: "Add to Google Wallet",
    preparing: "Opening Google Wallet…",
    failed: "Couldn’t open Google Wallet. Try again.",
  },
  pl: {
    apple: "Dodaj do Portfela Apple",
    appleDownload: "Pobierz kartę do Portfela Apple",
    google: "Dodaj do Portfela Google",
    preparing: "Otwieramy Portfel Google…",
    failed: "Nie udało się otworzyć Portfela Google. Spróbuj ponownie.",
  },
  ru: {
    apple: "Добавить в Apple Wallet",
    appleDownload: "Скачать карту для Apple Wallet",
    google: "Добавить в Google Кошелек",
    preparing: "Открываем Google Кошелек…",
    failed: "Не удалось открыть Google Кошелек. Попробуйте ещё раз.",
  },
  uk: {
    apple: "Додати до Apple Wallet",
    appleDownload: "Завантажити картку для Apple Wallet",
    google: "Додати в Google Гаманець",
    preparing: "Відкриваємо Google Гаманець…",
    failed: "Не вдалося відкрити Google Гаманець. Спробуйте ще раз.",
  },
} satisfies Record<Language, object>;

export interface AppleWalletLinkProps {
  language: Language;
  passUrl: string;
  supported: boolean;
  onHandoff?: () => void;
  /** A small "Apple Wallet" button, as on the back of the loyalty card. */
  compact?: boolean;
}

export const AppleWalletLink = ({
  language,
  passUrl,
  supported,
  onHandoff,
  compact = false,
}: AppleWalletLinkProps) => {
  const labels = copy[language];
  if (compact) {
    return (
      <a
        className="papu-wallet-compact"
        href={passUrl}
        onClick={onHandoff}
        aria-label={supported ? labels.apple : labels.appleDownload}
      >
        <img src="/assets/wallet/apple-wallet.png" width={20} height={20} alt="" />
        <span aria-hidden="true">Apple Wallet</span>
      </a>
    );
  }
  const badgeLanguage = appleBadgeLanguages.includes(language)
    ? language
    : appleBadgeLanguages.includes("en")
      ? "en"
      : undefined;
  if (supported && badgeLanguage) {
    return (
      <a className="papu-wallet-badge" href={passUrl} onClick={onHandoff}>
        <img src={`/assets/wallet/apple-${badgeLanguage}.svg`} alt={labels.apple} />
      </a>
    );
  }
  return (
    <a className="papu-wallet-apple-link" href={passUrl} onClick={onHandoff}>
      {supported && (
        <img
          src="/assets/wallet/apple-wallet.png"
          width={26}
          height={26}
          alt=""
          style={{ borderRadius: 6 }}
        />
      )}
      <span>{supported ? labels.apple : labels.appleDownload}</span>
      <ArrowDownToLine size={17} aria-hidden="true" />
    </a>
  );
};

export interface GoogleWalletButtonProps {
  apiBase: string;
  language: Language;
  onHandoff?: () => void;
  /** A small "Google Wallet" button matching the compact Apple one; messages are announced only. */
  compact?: boolean;
}

/** Google Wallet's coloured card stack, small, for the compact button. */
const GoogleWalletMark = () => {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2" y="3" width="16" height="9" rx="2.5" fill="#EA4335" />
      <rect x="2" y="5.5" width="16" height="9" rx="2.5" fill="#FBBC04" />
      <rect x="2" y="8" width="16" height="9" rx="2.5" fill="#34A853" />
      <path d="M2 12.5h16v2a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 14.5z" fill="#4285F4" />
    </svg>
  );
};

export const GoogleWalletButton = ({
  apiBase,
  language,
  onHandoff,
  compact = false,
}: GoogleWalletButtonProps) => {
  const labels = copy[language];
  const [phase, setPhase] = useState<"idle" | "opening" | "error">("idle");
  const active = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      const request = active.current;
      active.current = null;
      request?.abort();
    },
    [apiBase],
  );

  const add = async () => {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setPhase("opening");
    const timeout = window.setTimeout(() => request.abort(), 10_000);
    try {
      const response = await guestRequest<unknown>(`${apiBase}/loyalty/google-wallet`, {
        method: "POST",
        signal: request.signal,
      });
      if (request.signal.aborted) throw new Error("Wallet link request timed out");
      const url = readGoogleSaveURL(response);
      if (!url) throw new Error("Invalid Google Wallet link");
      onHandoff?.();
      window.location.assign(url);
      setPhase("idle");
    } catch {
      if (active.current === request) setPhase("error");
    } finally {
      window.clearTimeout(timeout);
      if (active.current === request) active.current = null;
    }
  };

  if (compact) {
    return (
      <>
        <button
          className="papu-wallet-compact"
          type="button"
          aria-disabled={phase === "opening"}
          aria-label={labels.google}
          onClick={() => void add()}
        >
          <GoogleWalletMark />
          <span aria-hidden="true">Google Wallet</span>
        </button>
        <span className="guest-sr-only" role="status">
          {phase === "opening" ? labels.preparing : phase === "error" ? labels.failed : ""}
        </span>
      </>
    );
  }

  return (
    <div className="papu-wallet-google">
      <button
        className="papu-wallet-badge"
        type="button"
        aria-disabled={phase === "opening"}
        onClick={() => void add()}
      >
        <img src={`/assets/wallet/google-${language}.svg`} alt={labels.google} />
      </button>
      {phase === "opening" && (
        <p className="papu-wallet-google-message" role="status">
          {labels.preparing}
        </p>
      )}
      {phase === "error" && (
        <p className="papu-wallet-google-message" role="alert">
          {labels.failed}
        </p>
      )}
    </div>
  );
};
