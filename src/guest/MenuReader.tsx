import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen } from "papu-guest-icons";
import type { VenueStatus } from "./api";
import type { Language } from "./catalog";
import { useVenue } from "./VenueContext";
import "./menu-reader.css";

const text = {
  pl: {
    title: "Menu",
    language: "Menu w języku polskim",
    unavailable: "Menu jest chwilowo niedostępne",
    open: "Otwórz menu PDF",
    newTab: "otwiera w nowej karcie",
    pdfLoading: "Wczytujemy podgląd PDF…",
    pdfUnavailable: "Nie udało się wczytać podglądu PDF",
    pdfHelp: "Otwórz plik PDF, aby przejrzeć wszystkie strony menu.",
    retry: "Spróbuj ponownie",
  },
  en: {
    title: "Menu",
    language: "Menu in Polish",
    unavailable: "The menu is temporarily unavailable",
    open: "Open the menu PDF",
    newTab: "opens in a new tab",
    pdfLoading: "Loading the PDF preview…",
    pdfUnavailable: "The PDF preview couldn't load",
    pdfHelp: "Open the PDF to browse every page of the menu.",
    retry: "Try again",
  },
  ru: {
    title: "Меню",
    language: "Меню на польском языке",
    unavailable: "Меню временно недоступно",
    open: "Открыть меню PDF",
    newTab: "откроется в новой вкладке",
    pdfLoading: "Загружается предпросмотр PDF…",
    pdfUnavailable: "Не удалось загрузить предпросмотр PDF",
    pdfHelp: "Откройте PDF, чтобы просмотреть все страницы меню.",
    retry: "Попробовать снова",
  },
  uk: {
    title: "Меню",
    language: "Меню польською",
    unavailable: "Меню тимчасово недоступне",
    open: "Відкрити меню у PDF",
    newTab: "відкриється в новій вкладці",
    pdfLoading: "Завантажуємо попередній перегляд PDF…",
    pdfUnavailable: "Не вдалося завантажити попередній перегляд PDF",
    pdfHelp: "Відкрийте PDF, щоб переглянути всі сторінки меню.",
    retry: "Спробувати ще раз",
  },
};

type ReaderText = (typeof text)[Language];
type LoadStatus = "loading" | "ready" | "error";

const retrySource = (source: string, attempt: number) => {
  if (!attempt) return source;
  const url = new URL(source, location.href);
  if (url.origin !== location.origin || url.search) return source;
  url.searchParams.set("menu-retry", String(attempt));
  return url.href;
};

interface PdfLinkProps {
  source: string;
  strings: ReaderText;
  compact?: boolean;
}

const PdfLink = ({ source, strings, compact = false }: PdfLinkProps) => {
  const linkText = compact ? "PDF" : strings.open;
  return (
    <a
      className={compact ? undefined : "guest-reader-open"}
      href={source}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${strings.open} (${strings.newTab})`}
    >
      {linkText}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  );
};

interface PdfPreviewProps {
  source: string;
  label: string;
  strings: ReaderText;
}

const PdfPreview = ({ source, label, strings }: PdfPreviewProps) => {
  const region = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const src = retrySource(source, attempt);

  useEffect(() => {
    const url = new URL(src, location.href);
    if (url.origin !== location.origin) return;
    const controller = new AbortController();
    // Frame load events do not distinguish rendered PDFs from error documents.
    void fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: controller.signal,
    })
      .then((response) => {
        if (
          controller.signal.aborted ||
          response.type === "opaqueredirect" ||
          response.status === 405 ||
          response.status === 501
        )
          return;
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || /^(text\/html|application\/json)\b/i.test(contentType))
          setStatus("error");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [src]);

  return (
    <div
      className="guest-reader-pdf-preview"
      ref={region}
      role="region"
      aria-label={label}
      tabIndex={-1}
    >
      {status !== "error" && (
        <iframe
          key={attempt}
          className="guest-pdf"
          title={label}
          src={src}
          onLoad={() => setStatus((previous) => (previous === "error" ? previous : "ready"))}
          onError={() => setStatus("error")}
        />
      )}
      {status === "loading" && (
        <p className="guest-reader-pdf-loading" role="status">
          {strings.pdfLoading}
        </p>
      )}
      {status === "error" && (
        <div className="guest-reader-state">
          <p role="alert">{strings.pdfUnavailable}</p>
          <button
            className="guest-reader-retry"
            type="button"
            onClick={() => {
              region.current?.focus({ preventScroll: true });
              setStatus("loading");
              setAttempt((count) => count + 1);
            }}
          >
            {strings.retry}
          </button>
          <PdfLink source={source} strings={strings} />
        </div>
      )}
    </div>
  );
};

interface MenuDocumentProps {
  pdf?: string;
  label: string;
  strings: ReaderText;
  venueName: string;
  polishOnly: boolean;
}

const MenuDocument = ({ pdf, label, strings, venueName, polishOnly }: MenuDocumentProps) => {
  const [nativePdf] = useState(
    () =>
      window.matchMedia("(max-width: 700px), (pointer: coarse)").matches ||
      navigator.pdfViewerEnabled === false,
  );

  return (
    <section className="guest-menu-reader" aria-labelledby="guest-reader-title">
      <header className="guest-reader-toolbar">
        <div className="guest-reader-heading">
          <span className="guest-reader-mark" aria-hidden="true">
            <BookOpen size={23} strokeWidth={1.7} />
          </span>
          <div>
            <p>{venueName}</p>
            <h2 id="guest-reader-title" tabIndex={-1}>
              {strings.title}
            </h2>
          </div>
        </div>
        {pdf && !nativePdf && (
          <div className="guest-reader-controls">
            <PdfLink source={pdf} strings={strings} compact />
          </div>
        )}
      </header>
      {polishOnly && (
        <div className="guest-reader-context">
          <p className="guest-reader-caption">{strings.language}</p>
        </div>
      )}
      {pdf ? (
        nativePdf ? (
          <div className="guest-reader-native-pdf">
            <p>{strings.pdfHelp}</p>
            <PdfLink source={pdf} strings={strings} />
          </div>
        ) : (
          <PdfPreview source={pdf} label={label} strings={strings} />
        )
      ) : (
        <p className="guest-reader-fallback">{strings.unavailable}</p>
      )}
    </section>
  );
};

export const venueMenu = (venue: VenueStatus, language: Language) => {
  const preferred = venue.menuPdf?.[language];
  const polish = venue.menuPdf?.pl;
  const pdf = preferred || polish || undefined;
  const polishOnly = language !== "pl" && !preferred && Boolean(polish);
  return { pdf, polishOnly };
};

export interface MenuReaderProps {
  language: Language;
}

export const MenuReader = ({ language }: MenuReaderProps) => {
  const { venue } = useVenue();
  const strings = text[language];
  const { pdf, polishOnly } = venueMenu(venue, language);
  return (
    <MenuDocument
      key={pdf ?? ""}
      pdf={pdf}
      label={`${venue.name} — ${strings.title}${polishOnly ? ` (${strings.language})` : ""}`}
      strings={strings}
      venueName={venue.name}
      polishOnly={polishOnly}
    />
  );
};
