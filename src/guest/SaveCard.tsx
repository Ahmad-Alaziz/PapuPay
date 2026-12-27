import { useState } from "react";
import { ArrowDownToLine } from "papu-guest-icons";
import type { Language } from "./catalog";
import "./loyalty-card.css";

const copy = {
  en: [
    "Save my QR as an image",
    "Show the saved code even when offline. Keep it private. See your balance in this browser.",
    "Couldn’t download the image. Take a screenshot of the QR instead.",
  ],
  pl: [
    "Zapisz kod QR jako obraz",
    "Pokaż zapisany kod nawet bez internetu. Nie udostępniaj go innym. Stan karty sprawdzisz w tej przeglądarce.",
    "Nie udało się pobrać obrazu. Zrób zrzut ekranu z kodem QR.",
  ],
  ar: [
    "احفظ رمز QR كصورة",
    "اعرض الرمز المحفوظ دون إنترنت. احتفظ به لنفسك وتابع رصيدك في هذا المتصفح.",
    "تعذّر تنزيل الصورة. التقط صورة شاشة لرمز QR.",
  ],
  ru: [
    "Сохранить QR-код как картинку",
    "Покажите сохранённый код даже без интернета. Не делитесь им. Баланс доступен в этом браузере.",
    "Не удалось скачать изображение. Сделайте снимок экрана с QR-кодом.",
  ],
  uk: [
    "Зберегти QR-код як зображення",
    "Покажіть збережений код навіть без інтернету. Не діліться ним. Баланс доступний у цьому браузері.",
    "Не вдалося завантажити зображення. Зробіть знімок екрана з QR-кодом.",
  ],
};

interface SaveCardProps {
  language: Language;
  name: string;
  code: string;
  checkout: string;
}

// Render locally. Like the Wallet barcode, this is a checkout identity, never
// a login URL, recovery token or a snapshot of a soon-to-be-stale balance.
export const SaveCard = ({ language, name, code, checkout }: SaveCardProps) => {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const labels = copy[language];
  const save = async () => {
    setFailed(false);
    setBusy(true);
    try {
      const { create } = await import("qrcode");
      const { modules } = create(checkout, { errorCorrectionLevel: "M" });
      const scale = 18;
      const size = (modules.size + 8) * scale;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size + 210;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Missing canvas");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, size, canvas.height);
      context.fillStyle = "#102e24";
      context.textAlign = "center";
      context.font = "bold 42px sans-serif";
      context.fillText(name, size / 2, 80, size - 64);
      for (let y = 0; y < modules.size; y++)
        for (let x = 0; x < modules.size; x++)
          if (modules.get(y, x))
            context.fillRect((x + 4) * scale, 100 + (y + 4) * scale, scale, scale);
      context.direction = "ltr";
      context.font = "bold 42px monospace";
      context.fillText(code.slice(0, 4) + " " + code.slice(4), size / 2, size + 138);
      context.font = "bold 22px sans-serif";
      context.fillText("PapuPay", size / 2, size + 184);
      const link = document.createElement("a");
      link.download = "PapuPay-QR.png";
      link.href = canvas.toDataURL("image/png");
      if (!link.href.startsWith("data:image/png")) throw new Error("Missing PNG");
      link.click();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="papu-loyalty-wallet">
      <button type="button" className="papu-loyalty-save" disabled={busy} onClick={save}>
        <span>{labels[0]}</span>
        <ArrowDownToLine size={20} aria-hidden />
      </button>
      <p role={failed ? "alert" : undefined}>{failed ? labels[2] : labels[1]}</p>
    </div>
  );
};
