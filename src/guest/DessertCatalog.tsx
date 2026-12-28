import { FileText, X } from "papu-guest-icons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MenuItem as Dessert } from "@/guest-api/types";
import type { Language } from "./catalog";
import { localizedDish, MenuList, MenuPhoto, MenuPrice } from "./MenuList";
import { copy as guestCopy } from "./copy";

const copy = {
  pl: {
    done: "Zamknij",
    polish: "W polskim menu",
  },
  ar: {
    done: "إغلاق",
    polish: "الاسم في القائمة البولندية",
  },
  en: {
    done: "Close",
    polish: "On the Polish menu",
  },
  ru: {
    done: "Закрыть",
    polish: "В польском меню",
  },
  uk: {
    done: "Закрити",
    polish: "У польському меню",
  },
};

const motionPreference = "(prefers-reduced-motion: reduce)";
export const dessertOverlayHistoryKey = "sweetoDessertOverlay";
interface Presentation {
  dessert: Dessert;
  origin?: DOMRect;
}

const dessertFromHistory = (desserts: Dessert[]) => {
  const marker = history.state?.[dessertOverlayHistoryKey];
  return marker?.kind === "photo"
    ? desserts.find((dessert) => dessert.id === marker.id)
    : undefined;
};

const thumbnailRect = (button?: HTMLButtonElement) =>
  button?.querySelector('.papu-menu-thumbnail[data-status="ready"] img')?.getBoundingClientRect();

const liftThumbnail = (dialog: HTMLDialogElement, target: HTMLImageElement, origin: DOMRect) => {
  if (!target.complete || !target.naturalWidth) return;
  const preferences = window.matchMedia(motionPreference);
  if (!origin.width || !origin.height || preferences.matches || !target.animate) return;
  const destination = target.getBoundingClientRect();
  if (!destination.width || !destination.height) return;
  const x = destination.left - origin.left;
  const y = destination.top - origin.top;
  const clone = document.createElement("img");
  clone.src = target.src;
  clone.alt = "";
  clone.setAttribute("aria-hidden", "true");
  clone.className = "papu-menu-photo-flight";
  Object.assign(clone.style, {
    left: `${origin.left}px`,
    top: `${origin.top}px`,
    width: `${origin.width}px`,
    height: `${origin.height}px`,
  });
  dialog.append(clone);
  target.style.visibility = "hidden";
  const animation = clone.animate(
    [
      { transform: "translate(0, 0)", width: `${origin.width}px`, height: `${origin.height}px` },
      {
        transform: `translate(${x}px, ${y}px)`,
        width: `${destination.width}px`,
        height: `${destination.height}px`,
        borderRadius: "12px",
      },
    ],
    { duration: 260, easing: "cubic-bezier(.22,1,.36,1)", fill: "both" },
  );
  let settled = false;
  const cleanup = () => {
    if (settled) return;
    settled = true;
    target.style.visibility = "";
    clone.remove();
    animation.cancel();
    preferences.removeEventListener("change", cleanup);
  };
  animation.finished.then(cleanup, cleanup);
  preferences.addEventListener("change", cleanup);
  return cleanup;
};

const DessertDetail = ({
  dessert,
  language,
  origin,
  onClose,
  returnFocus,
}: {
  dessert: Dessert;
  language: Language;
  origin?: DOMRect;
  onClose: () => void;
  returnFocus: () => void;
}) => {
  const t = copy[language];
  const { name, description, energy } = localizedDish(dessert, language);
  const host = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const focus = useRef(returnFocus);
  useLayoutEffect(() => {
    focus.current = returnFocus;
  }, [returnFocus]);
  useLayoutEffect(() => {
    const dialog = host.current;
    if (!dialog) return;
    dialog.showModal();
    close.current?.focus({ preventScroll: true });
    const image = dialog.querySelector<HTMLImageElement>(".papu-menu-detail-photo");
    // A cached image may still be decoding when the dialog mounts.
    let stop: (() => void) | undefined;
    const lift = () => {
      if (image && origin) stop = liftThumbnail(dialog, image, origin);
    };
    if (image?.complete) lift();
    else if (origin) image?.addEventListener("load", lift, { once: true });
    return () => {
      image?.removeEventListener("load", lift);
      stop?.();
      dialog.close();
      focus.current();
    };
  }, [origin]);

  return (
    <dialog
      ref={host}
      className="papu-menu-overlay"
      aria-labelledby="papu-menu-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="papu-menu-overlay-body">
        <div className="papu-menu-overlay-controls">
          <button
            type="button"
            ref={close}
            className="papu-menu-overlay-close"
            aria-label={t.done}
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {dessert.photoUrl && <MenuPhoto key={dessert.photoUrl} src={dessert.photoUrl} detail />}
        <h2 id="papu-menu-detail-title" className="papu-menu-detail-title">
          {name}
        </h2>
        <MenuPrice dish={dessert} language={language} />
        {description && (
          <p className="papu-menu-detail-description" dir="auto">
            {description}
          </p>
        )}
        {dessert.allergens && (
          <p className="papu-menu-detail-description">
            <strong>
              {
                {
                  en: "Allergens",
                  pl: "Alergeny",
                  ar: "مسببات الحساسية",
                  ru: "Аллергены",
                  uk: "Алергени",
                }[language]
              }
            </strong>{" "}
            · {dessert.allergens}
          </p>
        )}
        {(language !== "pl" || energy) && (
          <dl className="papu-menu-facts">
            {language !== "pl" && (
              <div>
                <dt>{t.polish}</dt>
                <dd lang="pl">{dessert.name}</dd>
              </div>
            )}
            {energy && (
              <div>
                <dt>{energy.label}</dt>
                <dd>{energy.value}</dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </dialog>
  );
};

export const DessertCatalog = ({
  items: desserts,
  language,
  onOriginal,
}: {
  language: Language;
  items: Dessert[];
  onOriginal?: () => void;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const closing = useRef(false);
  const [presentation, setPresentation] = useState<Presentation | null>(() => {
    const dessert = dessertFromHistory(desserts);
    return dessert ? { dessert } : null;
  });

  useEffect(() => {
    const restore = () => {
      closing.current = false;
      const dessert = dessertFromHistory(desserts);
      setPresentation(
        dessert ? { dessert, origin: thumbnailRect(triggers.current.get(dessert.id)) } : null,
      );
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [desserts]);

  const open = (dessert: Dessert, trigger: HTMLButtonElement) => {
    history.pushState(
      {
        ...history.state,
        [dessertOverlayHistoryKey]: { kind: "photo", id: dessert.id },
      },
      "",
    );
    setPresentation({ dessert, origin: thumbnailRect(trigger) });
  };

  const close = () => {
    if (closing.current) return;
    if (dessertFromHistory(desserts)) {
      closing.current = true;
      history.back();
    } else setPresentation(null);
  };

  return (
    <section
      className="sweeto-menu-reader papu-dessert-catalog"
      aria-labelledby="papu-dessert-title"
      lang={language}
    >
      <MenuList
        items={desserts}
        language={language}
        heading={heading}
        onOpen={open}
        register={(id, element) => {
          if (element) triggers.current.set(id, element);
          else triggers.current.delete(id);
        }}
      />
      {onOriginal && (
        <footer className="papu-dessert-footer">
          <button className="papu-dessert-archive" type="button" onClick={onOriginal}>
            <FileText size={16} aria-hidden="true" />
            {guestCopy[language].menuTitle} (PDF)
          </button>
        </footer>
      )}
      {presentation && (
        <DessertDetail
          key={presentation.dessert.id}
          dessert={presentation.dessert}
          language={language}
          origin={presentation.origin}
          onClose={close}
          returnFocus={() => {
            const trigger = triggers.current.get(presentation.dessert.id);
            (trigger?.isConnected ? trigger : heading.current)?.focus({
              preventScroll: true,
            });
          }}
        />
      )}
    </section>
  );
};
