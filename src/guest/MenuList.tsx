import { ArrowUpRight, Utensils } from "papu-guest-icons";
import { useState, type Ref } from "react";
import type { MenuItem } from "@/guest-api/types";
import { formatMenuPrice, menuSections } from "@/lib/menu";
import type { Language } from "./catalog";
import { copy } from "./copy";
import "./menu-reader.css";

const soldOut = {
  pl: "Wyprzedane",
  en: "Sold out",
  uk: "Розпродано",
  ru: "Распродано",
  ar: "نفدت الكمية",
};

const energyPerServing = {
  pl: { label: "Szacunkowa wartość energetyczna porcji", unit: "kcal" },
  en: { label: "Estimated calories per serving", unit: "kcal" },
  uk: { label: "Орієнтовна калорійність порції", unit: "ккал" },
  ru: { label: "Примерная калорийность порции", unit: "ккал" },
  ar: { label: "السعرات الحرارية التقديرية لكل حصة", unit: "سعرة حرارية" },
};

export const localizedDish = (dish: MenuItem, language: Language) => {
  const text = language === "pl" ? null : dish.translations?.[language];
  const { label, unit } = energyPerServing[language];
  return {
    name: text?.name || dish.name,
    description: text?.description || dish.description,
    summary: text?.summary || text?.description || dish.summary || dish.description,
    energy:
      dish.kcal == null ? null : { label, value: `${dish.kcal.toLocaleString(language)} ${unit}` },
  };
};

export const MenuPrice = ({ dish, language }: { dish: MenuItem; language: Language }) => {
  const price = formatMenuPrice(dish, language);
  if (!price && !dish.soldOut) return null;
  return (
    <span className="papu-menu-meta">
      {price && <bdi className="papu-menu-price">{price}</bdi>}
      {dish.soldOut && <span className="papu-menu-sold-out">{soldOut[language]}</span>}
    </span>
  );
};

/** Reserve the photo's space and keep the dish readable even when its upload fails. */
export const MenuPhoto = ({ src, detail = false }: { src: string; detail?: boolean }) => {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  return (
    <span
      className={
        detail ? "papu-menu-photo papu-menu-detail-frame" : "papu-menu-photo papu-menu-thumbnail"
      }
      aria-hidden="true"
      data-status={status}
    >
      {status === "error" ? (
        <Utensils className="papu-menu-photo-fallback" size={32} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- venue uploads from Storage
        <img
          className={detail ? "papu-menu-detail-photo" : undefined}
          src={src}
          alt=""
          decoding="async"
          loading={detail ? "eager" : "lazy"}
          onLoad={() => setStatus("ready")}
          onError={() => setStatus("error")}
        />
      )}
      {!detail && <ArrowUpRight size={16} />}
    </span>
  );
};

interface MenuListProps {
  items: MenuItem[];
  language: Language;
  heading?: Ref<HTMLHeadingElement>;
  register?: (id: string, button: HTMLButtonElement | null) => void;
  onOpen?: (item: MenuItem, button: HTMLButtonElement) => void;
}

/** The guest catalog and the live, non-interactive merchant preview share this layout. */
export const MenuList = ({ items, language, heading, register, onOpen }: MenuListProps) => (
  <>
    <header className="papu-dessert-heading">
      <h2 id="papu-dessert-title" ref={heading} tabIndex={-1}>
        {copy[language].menuTitle}
      </h2>
    </header>
    {menuSections(items, language).map((section) => (
      <div key={section.category} className="papu-menu-section">
        {section.heading && <h3 dir="auto">{section.heading}</h3>}
        <ul className="papu-dessert-list" role="list">
          {section.dishes.map((dish) => {
            const { name, summary, energy } = localizedDish(dish, language);
            const descriptionIds = [summary && dish.id + "-summary", energy && dish.id + "-energy"]
              .filter(Boolean)
              .join(" ");
            return (
              <li className="papu-dessert-item" key={dish.id}>
                <button
                  ref={(element) => register?.(dish.id, element)}
                  type="button"
                  className="papu-menu-open-detail"
                  aria-haspopup="dialog"
                  aria-describedby={descriptionIds || undefined}
                  aria-labelledby={dish.id + "-title"}
                  onClick={(event) => onOpen?.(dish, event.currentTarget)}
                >
                  {dish.photoUrl && <MenuPhoto key={dish.photoUrl} src={dish.photoUrl} />}
                  <span className="papu-dessert-info">
                    <span id={dish.id + "-title"} className="papu-menu-item-heading">
                      <strong dir="auto">{name}</strong>
                      <MenuPrice dish={dish} language={language} />
                    </span>
                    {summary && (
                      <span id={dish.id + "-summary"} dir="auto">
                        {summary}
                      </span>
                    )}
                    {energy && (
                      <span id={dish.id + "-energy"}>
                        <span className="sweeto-sr-only">{energy.label} </span>
                        <span aria-hidden="true">≈ </span>
                        {energy.value}
                      </span>
                    )}
                  </span>
                  {!dish.photoUrl && <ArrowUpRight size={16} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ))}
  </>
);
