"use client";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { instagramHandle } from "@/merchant/instagram";
import {
  BookOpen,
  Heart,
  Send,
  Camera,
  Wifi,
  Star,
  Plus,
  Trash2,
  ChevronDown,
  Eye,
} from "lucide-react";
import { saveGuestOptions, saveMenuItems } from "@/merchant/actions/venue-settings";
import type { GuestOptions, MenuEntry } from "@/merchant/guest-options";
import type { DashboardDictionary, DashboardLocale } from "@/merchant/i18n";
import { experienceCopy } from "./experience-copy";
import { Panel, Field, Notice } from "./form";
import { useGuestDraft } from "./preview-swap";
import { menuLanguages, type MenuLanguage } from "@/merchant/venue-rules";
import { AssetUpload } from "./asset-upload";
import { formatMenuPrice, menuCurrencies, parseMenuPrice, publicMenuItem } from "@/lib/menu";

interface Props {
  venueId: string;
  locale: DashboardLocale;
}
interface Photo {
  id: string;
  url: string;
  contentType: string;
  byteSize: number;
}
const SaveForm = ({
  locale,
  children,
  save,
  sticky = false,
}: {
  sticky?: boolean;
  locale: DashboardLocale;
  children: ReactNode;
  save: () => Promise<{ ok: boolean }>;
}) => {
  const [busy, start] = useTransition();
  const [status, setStatus] = useState<boolean | null>(null);
  const text = experienceCopy(locale);
  return (
    <form
      className="grid min-w-0 gap-5"
      onChange={() => setStatus(null)}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('button[type="button"]')) {
          setStatus(null);
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          try {
            setStatus((await save()).ok);
          } catch {
            setStatus(false);
          }
        });
      }}
    >
      <fieldset className="grid min-w-0 gap-4" disabled={busy}>
        {children}
      </fieldset>
      <div
        className={
          sticky
            ? "sticky bottom-2 z-10 grid gap-2 rounded-3xl bg-card/95 p-2 shadow-sm backdrop-blur-sm"
            : "grid gap-5"
        }
      >
        {status !== null && (
          <Notice tone={status ? "success" : "error"}>{status ? text.success : text.failed}</Notice>
        )}
        <button
          type="submit"
          className={`rounded-full bg-leaf px-6 py-3 font-semibold text-white disabled:opacity-50 ${sticky ? "" : "justify-self-start"}`}
          disabled={busy}
        >
          {text.save}
        </button>
      </div>
    </form>
  );
};

export const GuestOptionsForm = ({
  locale,
  venueId,
  initial,
  labels,
}: { initial: GuestOptions; labels: DashboardDictionary["nav"] } & Props) => {
  const t = experienceCopy(locale);
  const [value, setValue] = useState(initial);
  const { update } = useGuestDraft();
  useEffect(() => update(value), [update, value]);
  const icons = {
    menu: BookOpen,
    loyalty: Heart,
    instagram: Camera,
    feedback: Send,
    wifi: Wifi,
    reviews: Star,
  };
  return (
    <Panel id="services" title={t.title} description={t.intro}>
      <SaveForm locale={locale} save={() => saveGuestOptions(venueId, value)}>
        <div className="divide-y divide-border">
          {(Object.keys(icons) as (keyof typeof icons)[]).map((key) => {
            const Icon = icons[key];
            return (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-3 py-3 font-semibold text-leaf"
              >
                <Icon size={20} aria-hidden />
                {key === "instagram" ? "Instagram" : key === "feedback" ? t.inbox : labels[key]}
                <input
                  type="checkbox"
                  className="peer sr-only"
                  role="switch"
                  checked={value.features[key]}
                  onChange={(event) =>
                    setValue({
                      ...value,
                      features: { ...value.features, [key]: event.target.checked },
                    })
                  }
                />
                <span
                  aria-hidden
                  className="ml-auto w-12 shrink-0 rounded-full bg-neutral-300 p-1 transition-colors peer-checked:bg-leaf peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-checked:[&>span]:translate-x-5"
                >
                  <span className="block size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none" />
                </span>
              </label>
            );
          })}
        </div>
        <Field
          id="instagram"
          label="Instagram"
          dir="ltr"
          maxLength={512}
          placeholder="@username"
          value={value.instagram}
          hint={
            {
              en: "Enter a handle or profile URL. Leave empty to hide it.",
              pl: "Wpisz nazwę użytkownika lub link do profilu. Puste pole ukrywa link.",
              uk: "Введіть ім’я користувача або посилання на профіль. Порожнє поле приховує його.",
              ru: "Введите имя пользователя или ссылку на профиль. Оставьте поле пустым, чтобы скрыть ссылку.",
              ar: "أدخل اسم الحساب أو رابط الملف الشخصي. اتركه فارغًا لإخفائه.",
            }[locale]
          }
          onChange={(event) => setValue({ ...value, instagram: event.target.value })}
          aria-invalid={Boolean(value.instagram && !instagramHandle(value.instagram))}
        />
        {value.instagram && !instagramHandle(value.instagram) && (
          <p role="alert" className="text-sm text-destructive">
            {
              {
                en: "Use an Instagram profile, such as @username.",
                pl: "Wpisz profil, np. @username.",
                ru: "Укажите профиль, например @username.",
                uk: "Вкажіть профіль, наприклад @username.",
                ar: "أدخل حساب إنستغرام مثل ‎@username.",
              }[locale]
            }
          </p>
        )}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t.photo}</legend>
          <div className="flex flex-wrap gap-2">
            {(["full", "cutout"] as const).map((mode) => (
              <label
                key={mode}
                className="flex cursor-pointer items-center gap-2 rounded-2xl border border-border px-4 py-3 text-sm font-semibold has-checked:border-leaf has-checked:bg-secondary"
              >
                <input
                  className="accent-leaf"
                  type="radio"
                  name="cover"
                  checked={value.bannerMode === mode}
                  onChange={() => setValue({ ...value, bannerMode: mode })}
                />
                {t[mode]}
              </label>
            ))}
          </div>
        </fieldset>
        <Field
          id="portal"
          label={t.portal}
          type="url"
          pattern="https://.+"
          maxLength={2048}
          placeholder="https://"
          value={value.wifiUrl}
          hint={t.portalHint}
          onChange={(event) => setValue({ ...value, wifiUrl: event.target.value })}
        />
      </SaveForm>
    </Panel>
  );
};

interface Row extends MenuEntry {
  photo: Photo | null;
}

const PriceInput = ({
  row,
  locale,
  onPrice,
}: {
  row: Row;
  locale: DashboardLocale;
  onPrice: (minor: number | null) => void;
}) => {
  const t = experienceCopy(locale);
  const [text, setText] = useState(() =>
    row.priceMinor == null
      ? ""
      : (row.priceMinor / 100).toFixed(2).replace(".", locale === "en" ? "." : ","),
  );
  const [touched, setTouched] = useState(false);
  const invalid = parseMenuPrice(text) === undefined;
  return (
    <Field
      id={row.id + "-price"}
      label={t.price}
      dir="ltr"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      className="min-w-0"
      aria-invalid={touched && invalid}
      hint={touched && invalid ? t.priceError : undefined}
      onBlur={() => setTouched(true)}
      onInvalid={() => setTouched(true)}
      onChange={(event) => {
        const input = event.currentTarget;
        const minor = parseMenuPrice(input.value);
        setText(input.value);
        input.setCustomValidity(minor === undefined ? t.priceError : "");
        onPrice(minor ?? null);
      }}
    />
  );
};

// Translations belong to the category. A dish moved to another group inherits
// that group's labels without losing its own translated name and description.
const moveDish = (row: Row, category: string, rows: Row[]): Row => {
  if ((row.category ?? "").trim() === category.trim()) return { ...row, category };
  const sibling = category.trim() && rows.find((item) => item.category?.trim() === category.trim());
  const translations = { ...row.translations };
  for (const code of menuLanguages) {
    if (code === "pl") continue;
    const label = sibling ? sibling.translations?.[code]?.category : "";
    if (translations[code] || label) {
      translations[code] = {
        name: "",
        description: "",
        summary: "",
        ...translations[code],
        category: label ?? "",
      };
    }
  }
  return { ...row, category, translations };
};

export const MenuEditor = ({
  venueId,
  locale,
  initial,
  upload,
}: { initial: Row[]; upload: DashboardDictionary["venue"]["upload"] } & Props) => {
  const t = experienceCopy(locale);
  const [rows, setRows] = useState(initial);
  const [language, setLanguage] = useState<MenuLanguage>("pl");
  const { update } = useGuestDraft();
  useEffect(() => {
    update({ menuItems: rows.map(publicMenuItem), menuLanguage: language });
  }, [rows, language, update]);
  const categories = [...new Set(rows.map((item) => item.category?.trim()).filter(Boolean))];
  const shortLabel = {
    en: "Short description",
    pl: "Krótki opis",
    ar: "وصف قصير",
    uk: "Короткий опис",
    ru: "Краткое описание",
  }[locale];
  const change = (id: string, fields: Partial<Row>) =>
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...fields } : row)));
  return (
    <Panel id="dishes" title={t.dishes} description={t.dishesHint} className="min-w-0 p-4 sm:p-8">
      <SaveForm
        sticky
        locale={locale}
        save={() => {
          if (rows.some((row) => !row.name.trim())) {
            setLanguage("pl");
            return Promise.resolve({ ok: false });
          }
          return saveMenuItems(
            venueId,
            rows.map(({ photo, ...item }) => ({ ...item, photoId: photo?.id ?? item.photoId })),
          );
        }}
      >
        <datalist id="menu-categories">
          {categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
        {rows.length > 0 && (
          <a
            className="inline-flex items-center gap-2 justify-self-start py-2 text-sm font-bold text-leaf xl:hidden"
            href="#menu-preview"
          >
            <Eye size={16} aria-hidden />
            {t.preview}
          </a>
        )}
        <div className="flex flex-wrap gap-1 rounded-2xl bg-secondary p-1.5">
          {menuLanguages.map((code) => (
            <button
              type="button"
              key={code}
              aria-pressed={language === code}
              className="flex-1 rounded-xl px-2 py-2 text-sm font-bold uppercase text-leaf aria-pressed:bg-white aria-pressed:shadow-sm"
              onClick={() => setLanguage(code)}
            >
              {code}
            </button>
          ))}
        </div>
        {rows.map((row, index) => {
          const translation = language === "pl" ? row : row.translations?.[language];
          const updateText = (
            key: "name" | "summary" | "description" | "category",
            value: string,
          ) => {
            if (language === "pl") {
              if (key === "category") change(row.id, moveDish(row, value, rows));
              else change(row.id, { [key]: value });
              return;
            }
            setRows((current) =>
              current.map((item) => {
                const sameCategory =
                  key === "category" &&
                  row.category?.trim() &&
                  item.category?.trim() === row.category.trim();
                if (item.id !== row.id && !sameCategory) return item;
                return {
                  ...item,
                  translations: {
                    ...item.translations,
                    [language]: {
                      name: "",
                      summary: "",
                      description: "",
                      ...item.translations?.[language],
                      [key]: value,
                    },
                  },
                };
              }),
            );
          };
          const price = formatMenuPrice(row, locale);
          const title = translation?.name || row.name || t.name;
          return (
            <div key={row.id} className="min-w-0 rounded-3xl border border-border bg-white/40">
              <details className="group min-w-0" open={!initial.some((item) => item.id === row.id)}>
                <summary className="flex cursor-pointer list-none items-center gap-3 p-3 text-leaf sm:p-4 [&::-webkit-details-marker]:hidden">
                  {row.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- venue upload from Storage
                    <img
                      alt=""
                      src={row.photo.url}
                      className="size-11 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary font-semibold">
                      {index + 1}
                    </span>
                  )}
                  <span className="grid min-w-0 flex-1 gap-1">
                    <strong dir="auto" className="wrap-anywhere">
                      {title}
                    </strong>
                    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                      {price && <bdi className="font-bold tabular-nums">{price}</bdi>}
                      {(translation?.category || row.category) && (
                        <bdi className="wrap-anywhere text-muted-foreground">
                          {translation?.category || row.category}
                        </bdi>
                      )}
                    </span>
                  </span>
                  <ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden />
                </summary>
                <div className="grid min-w-0 gap-4 px-3 pb-4 sm:px-4">
                  <Field
                    id={row.id}
                    label={t.name}
                    dir="auto"
                    required={language === "pl"}
                    maxLength={100}
                    value={translation?.name ?? ""}
                    onChange={(e) => updateText("name", e.target.value)}
                  />
                  {(language === "pl" || row.category?.trim()) && (
                    <Field
                      id={row.id + "-category"}
                      label={t.category}
                      list={language === "pl" ? "menu-categories" : undefined}
                      dir="auto"
                      maxLength={60}
                      value={translation?.category ?? ""}
                      hint={language === "pl" ? undefined : t.categoryHint}
                      placeholder={language === "pl" ? undefined : row.category}
                      onChange={(e) => updateText("category", e.target.value)}
                    />
                  )}
                  <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-start gap-2">
                    <PriceInput
                      row={row}
                      locale={locale}
                      onPrice={(priceMinor) => change(row.id, { priceMinor })}
                    />
                    <label className="grid gap-2 text-sm font-semibold">
                      {t.currency}
                      <select
                        className="h-12 w-full rounded-2xl border border-border bg-white/70 px-3 text-base outline-none focus-visible:border-leaf focus-visible:ring-3 focus-visible:ring-leaf/20"
                        dir="ltr"
                        value={row.currency}
                        onChange={(event) =>
                          change(row.id, { currency: event.target.value as Row["currency"] })
                        }
                      >
                        {menuCurrencies.map((currency) => (
                          <option key={currency}>{currency}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <AssetUpload
                    kind="MENU_IMAGE"
                    venueId={venueId}
                    labels={upload}
                    title={row.name || t.dishes}
                    current={row.photo}
                    onPhoto={(photo) => change(row.id, { photo, photoId: photo?.id ?? null })}
                    hint="PNG, JPEG, WebP · 5 MB"
                    accept="image/png,image/jpeg,image/webp"
                  />
                  <Field
                    id={row.id + "-summary-field"}
                    label={shortLabel}
                    maxLength={180}
                    value={translation?.summary ?? ""}
                    onChange={(e) => updateText("summary", e.target.value)}
                  />
                  <label className="grid gap-2 text-sm font-semibold">
                    {t.description}
                    <textarea
                      className="min-h-24 rounded-2xl border border-border bg-white/70 p-4 text-base font-normal"
                      maxLength={700}
                      dir="auto"
                      value={translation?.description ?? ""}
                      onChange={(e) => updateText("description", e.target.value)}
                    />
                  </label>
                  <div className="grid items-end gap-3 sm:grid-cols-2">
                    <Field
                      id={row.id + "-kcal"}
                      label={t.kcal}
                      type="number"
                      inputMode="numeric"
                      className="min-w-0"
                      min={0}
                      max={99999}
                      value={row.kcal ?? ""}
                      onChange={(e) =>
                        change(row.id, {
                          kcal: e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                    />
                    <Field
                      id={row.id + "-allergens"}
                      label={t.allergens}
                      className="min-w-0"
                      maxLength={300}
                      value={row.allergens}
                      onChange={(e) => change(row.id, { allergens: e.target.value })}
                    />
                  </div>
                  <button
                    type="button"
                    className="flex items-center gap-2 justify-self-start rounded-full p-3 text-sm font-semibold text-destructive hover:bg-destructive/10"
                    aria-label={upload.remove + " " + row.name}
                    onClick={() => setRows(rows.filter((item) => item.id !== row.id))}
                  >
                    <Trash2 size={16} aria-hidden /> {upload.remove}
                  </button>
                </div>
              </details>
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-b-3xl border-t border-border px-4 py-2 text-sm font-semibold text-muted-foreground has-checked:bg-peach has-checked:text-leaf">
                <span>
                  {t.soldOut} <span className="sr-only">{title}</span>
                </span>
                <input
                  className="peer sr-only"
                  type="checkbox"
                  role="switch"
                  checked={row.soldOut}
                  onChange={(e) => change(row.id, { soldOut: e.target.checked })}
                />
                <span
                  aria-hidden
                  className="w-10 shrink-0 rounded-full bg-neutral-300 p-1 transition-colors peer-checked:bg-leaf peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-checked:[&>span]:translate-x-4 rtl:peer-checked:[&>span]:-translate-x-4"
                >
                  <span className="block size-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none" />
                </span>
              </label>
            </div>
          );
        })}
        <button
          type="button"
          className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-leaf/40 p-4 font-semibold text-leaf hover:bg-secondary"
          disabled={rows.length >= 80}
          onClick={() => {
            setLanguage("pl");
            setRows([
              ...rows,
              {
                id: crypto.randomUUID(),
                photo: null,
                photoId: null,
                name: "",
                priceMinor: null,
                currency: rows.at(-1)?.currency ?? "PLN",
                soldOut: false,
                description: "",
                allergens: "",
                kcal: null,
              },
            ]);
          }}
        >
          <Plus size={18} />
          {t.add}
        </button>
      </SaveForm>
    </Panel>
  );
};
