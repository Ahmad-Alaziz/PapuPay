"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { preload } from "react-dom";
import { GuestRequestError, guestRequest, type VenueStatus } from "@/guest/api";
import { initialLanguage } from "@/guest/catalog";
import { copy } from "@/guest/copy";
import { parseRecoveryLink, type RecoveryLink } from "@/guest/recovery-link";
import { guestRoute } from "@/guest/route";

const subscribe = () => () => {};
const serverLanguage = () => "pl" as const;

type EntryState =
  | {
      status: "ready";
      App: typeof import("@/guest/GuestApp").GuestApp;
      venue: VenueStatus;
      recovery: RecoveryLink | null;
    }
  | { status: "missing" | "offline" | "reload" };

export const VenueEntry = ({ children, slug }: { children: ReactNode; slug: string }) => {
  const [state, setState] = useState<EntryState>();
  const language = useSyncExternalStore(subscribe, initialLanguage, serverLanguage);
  const [attempt, setAttempt] = useState(0);
  const recovery = useRef<RecoveryLink | null>(null);

  useEffect(() => {
    const { pathname, search, hash } = location;
    const { view } = guestRoute(pathname);
    if (view === "restore" && hash) {
      // Keep the bearer fragment out of the address bar, including during a slow load or retry.
      recovery.current = parseRecoveryLink(pathname, hash);
      history.replaceState(history.state, "", pathname + search);
    }
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  useEffect(() => {
    const { view } = guestRoute(location.pathname);
    const controller = new AbortController();
    const { signal } = controller;
    let chunkFailed = false;
    const timeout = setTimeout(() => {
      controller.abort();
      setState({ status: "offline" });
    }, 15000);

    // Keep the server-rendered layout in place until both dependencies are ready.
    // Deferring one microtask skips React's discarded Strict Mode mount.
    queueMicrotask(() => {
      if (signal.aborted) return;
      const app = import("@/guest/GuestApp").catch((error) => {
        chunkFailed = true;
        throw error;
      });
      const data = guestRequest<VenueStatus>(`/api/v/${slug}/venue`, { signal }).then((venue) => {
        if (venue.id !== slug || !venue.theme) throw new Error("Unexpected venue response");
        if (!signal.aborted && view === "home" && venue.photoUrl) {
          preload(venue.photoUrl, { as: "image", fetchPriority: "high" });
        }
        return venue;
      });
      void Promise.all([app, data])
        .then(([{ GuestApp }, venue]) => {
          if (!signal.aborted)
            setState({ status: "ready", App: GuestApp, venue, recovery: recovery.current });
        })
        .catch((error) => {
          if (signal.aborted) return;
          const missing = error instanceof GuestRequestError && error.status === 404;
          setState({ status: missing ? "missing" : chunkFailed ? "reload" : "offline" });
          controller.abort();
        })
        .finally(() => clearTimeout(timeout));
    });

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [slug, attempt]);

  const t = copy[language];
  if (!state)
    return (
      <>
        <span role="status" lang={language} className="venue-skeleton-label">
          {t.openingVenue}
        </span>
        {children}
      </>
    );
  if (state.status === "ready") {
    const { App, venue } = state;
    return <App venue={venue} initialRecovery={state.recovery} />;
  }

  return (
    <main className="venue-entry-error">
      <h1>{state.status === "missing" ? t.missing : "PapuPay"}</h1>
      <p role="alert">{state.status === "missing" ? t.missingText : t.connection}</p>
      <button
        type="button"
        onClick={() => {
          if (state.status === "reload") {
            if (recovery.current)
              history.replaceState(history.state, "", "#token=" + recovery.current.token);
            location.reload();
            return;
          }
          setState(undefined);
          setAttempt((n) => n + 1);
        }}
      >
        {t.retry}
      </button>
    </main>
  );
};
