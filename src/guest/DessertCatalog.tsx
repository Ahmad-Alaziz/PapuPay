import { FileText, X } from "papu-guest-icons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MenuItem as Dessert } from "@/guest-api/types";
import type { Language } from "./catalog";
import { localizedDish, MenuList, MenuPrice } from "./MenuList";
import { copy as guestCopy } from "./copy";

const copy = {
  pl: {
    done: "Zamknij",
    polish: "W polskim menu",
    energy: "Wartość energetyczna porcji",
    kcal: "kcal",
  },
  ar: {
    done: "إغلاق",
    polish: "الاسم في القائمة البولندية",
    energy: "السعرات لكل حصة",
    kcal: "سعرة حرارية",
  },
  en: {
    done: "Close",
    polish: "On the Polish menu",
    energy: "Energy per serving",
    kcal: "kcal",
  },
  ru: {
    done: "Закрыть",
    polish: "В польском меню",
    energy: "Энергетическая ценность порции",
    kcal: "ккал",
  },
  uk: {
    done: "Закрити",
    polish: "У польському меню",
    energy: "Енергетична цінність порції",
    kcal: "ккал",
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

const liftThumbnail = (dialog: HTMLDialogElement, target: HTMLImageElement, origin: DOMRect) => {
  const preferences = window.matchMedia(motionPreference);
  if (!origin.width || !origin.height || preferences.matches || !target.animate) return;
  const destination = target.getBoundingClientRect();
  if (!destination.width || !destination.height) return;
  const scale = Math.min(destination.width / origin.width, destination.height / origin.height);
  const x = destination.left + (destination.width - origin.width * scale) / 2 - origin.left;
  const y = destination.top + (destination.height - origin.height * scale) / 2 - origin.top;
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
      { transform: "translate(0, 0) scale(1)" },
      { transform: `translate(${x}px, ${y}px) scale(${scale})` },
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
  kcal,
  origin,
  onClose,
  returnFocus,
}: {
  dessert: Dessert;
  language: Language;
  kcal?: number;
  origin?: DOMRect;
  onClose: () => void;
  returnFocus: () => void;
}) => {
  const t = copy[language];
  const { name, description } = localizedDish(dessert, language);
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
    const stop = image && origin ? liftThumbnail(dialog, image, origin) : undefined;
    return () => {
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
        {dessert.photoUrl && (
          <img
            className="papu-menu-detail-photo"
            src={dessert.photoUrl ?? undefined}
            alt=""
            width={589}
            height={440}
          />
        )}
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
        {(language !== "pl" || kcal !== undefined) && (
          <dl className="papu-menu-facts">
            {language !== "pl" && (
              <div>
                <dt>{t.polish}</dt>
                <dd lang="pl">{dessert.name}</dd>
              </div>
            )}
            {kcal !== undefined && (
              <div>
                <dt>{t.energy}</dt>
                <dd>
                  {kcal.toLocaleString(language)} {t.kcal}
                </dd>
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
        dessert
          ? {
              dessert,
              origin: triggers.current
                .get(dessert.id)
                ?.querySelector("img")
                ?.getBoundingClientRect(),
            }
          : null,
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
    setPresentation({
      dessert,
      origin: trigger.querySelector("img")?.getBoundingClientRect(),
    });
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
          kcal={presentation.dessert.kcal ?? undefined}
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
