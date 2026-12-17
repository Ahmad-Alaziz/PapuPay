import "server-only";
import type { DashboardLocale as Locale } from "@/merchant/i18n/config";
import { escapeHtml, sendTransactionalEmail, transactionalEmailConfigured } from "@/lib/mailjet";

const copy = {
  ar: {
    loginSubject: (code: string) => `رمز الدخول إلى PapuPay هو ${code}`,
    loginIntro:
      "أدخل الرمز في صفحة تسجيل الدخول أو استخدم الزر للدخول على هذا الجهاز. يُستخدم الرمز أو الرابط مرة واحدة خلال 15 دقيقة.",
    loginCodeLabel: "رمز الدخول",
    loginButton: "تسجيل الدخول إلى PapuPay",
    loginIgnore: "إن لم تطلب تسجيل الدخول، يمكنك تجاهل الرسالة.",
    inviteSubject: (org: string) => `دعوة لإدارة ${org} على PapuPay`,
    inviteIntro: (org: string, role: string) =>
      `تلقّيت دعوة للانضمام إلى ${org} على PapuPay بصفتك ${role}. من هنا يمكنك إعداد القائمة وشبكة الواي فاي وتقييمات Google وبطاقة الولاء التي يفتحها زوارك بلمسة واحدة.`,
    inviteButton: "قبول الدعوة",
    inviteExpiry: "تنتهي صلاحية الدعوة بعد 7 أيام.",
    roles: { OWNER: "مالكًا", MANAGER: "مديرًا", STAFF: "موظفًا" },
  },
  en: {
    loginSubject: (code: string) => `Your PapuPay sign-in code: ${code}`,
    loginIntro:
      "Enter this code on the sign-in page, or use the button to sign in on this device. Both work once and expire in 15 minutes.",
    loginCodeLabel: "Your sign-in code",
    loginButton: "Sign in to PapuPay",
    loginIgnore: "If you didn't ask to sign in, you can ignore this email.",
    inviteSubject: (org: string) => `You're invited to manage ${org} on PapuPay`,
    inviteIntro: (org: string, role: string) =>
      `You've been invited to join ${org} on PapuPay as ${role}. PapuPay is where you set up the menu, Wi-Fi, Google reviews and loyalty card your guests open with a tap.`,
    inviteButton: "Accept the invitation",
    inviteExpiry: "The invitation expires in 7 days.",
    roles: { OWNER: "an owner", MANAGER: "a manager", STAFF: "staff" },
  },
  pl: {
    loginSubject: (code: string) => `Twój kod logowania do PapuPay: ${code}`,
    loginIntro:
      "Wpisz ten kod na stronie logowania albo użyj przycisku, aby zalogować się na tym urządzeniu. Kod i przycisk działają jeden raz i wygasają po 15 minutach.",
    loginCodeLabel: "Twój kod logowania",
    loginButton: "Zaloguj się do PapuPay",
    loginIgnore: "Jeśli to nie Ty prosisz o logowanie, zignoruj tę wiadomość.",
    inviteSubject: (org: string) => `Zaproszenie do zarządzania ${org} w PapuPay`,
    inviteIntro: (org: string, role: string) =>
      `Zaproszono Cię do ${org} w PapuPay jako ${role}. W PapuPay ustawisz menu, Wi-Fi, opinie Google i kartę lojalnościową, które goście otwierają jednym zbliżeniem telefonu.`,
    inviteButton: "Przyjmij zaproszenie",
    inviteExpiry: "Zaproszenie wygasa po 7 dniach.",
    roles: { OWNER: "właściciel", MANAGER: "menedżer", STAFF: "obsługa" },
  },
  uk: {
    loginSubject: (code: string) => `Ваш код для входу в PapuPay: ${code}`,
    loginIntro:
      "Введіть цей код на сторінці входу або натисніть кнопку, щоб увійти на цьому пристрої. Код і кнопка діють один раз і спливають через 15 хвилин.",
    loginCodeLabel: "Ваш код для входу",
    loginButton: "Увійти до PapuPay",
    loginIgnore: "Якщо ви не запитували вхід, просто проігноруйте цей лист.",
    inviteSubject: (org: string) => `Запрошення керувати ${org} у PapuPay`,
    inviteIntro: (org: string, role: string) =>
      `Вас запрошено приєднатися до ${org} у PapuPay як ${role}. У PapuPay ви налаштовуєте меню, Wi-Fi, відгуки Google і картку лояльності, які гості відкривають одним дотиком телефону.`,
    inviteButton: "Прийняти запрошення",
    inviteExpiry: "Запрошення діє 7 днів.",
    roles: { OWNER: "власник", MANAGER: "менеджер", STAFF: "персонал" },
  },
  ru: {
    loginSubject: (code: string) => `Ваш код для входа в PapuPay: ${code}`,
    loginIntro:
      "Введите этот код на странице входа или нажмите кнопку, чтобы войти на этом устройстве. Код и кнопка действуют один раз и истекают через 15 минут.",
    loginCodeLabel: "Ваш код для входа",
    loginButton: "Войти в PapuPay",
    loginIgnore: "Если вы не запрашивали вход, просто проигнорируйте это письмо.",
    inviteSubject: (org: string) => `Приглашение управлять ${org} в PapuPay`,
    inviteIntro: (org: string, role: string) =>
      `Вас пригласили присоединиться к ${org} в PapuPay в роли «${role}». В PapuPay вы настраиваете меню, Wi-Fi, отзывы Google и карту лояльности, которые гости открывают одним касанием телефона.`,
    inviteButton: "Принять приглашение",
    inviteExpiry: "Приглашение действует 7 дней.",
    roles: { OWNER: "владелец", MANAGER: "менеджер", STAFF: "персонал" },
  },
} as const;

interface LayoutCode {
  label: string;
  value: string;
}

const layout = (
  locale: Locale,
  intro: string,
  button: string,
  url: string,
  footer: string,
  code?: LayoutCode,
) => {
  const text = `${intro}\n\n${code ? `${code.label}: ${code.value}\n\n` : ""}${url}\n\n${footer}\n\nPapuPay`;
  const codeBlock = code
    ? `<p style="margin:0 0 6px;font-size:13px;color:#46594e">${escapeHtml(code.label)}</p>
<p dir="ltr" style="margin:0 0 28px;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:8px">${escapeHtml(code.value)}</p>`
    : "";
  const html = `<!doctype html><html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}"><body style="margin:0;background:#fff5e7;font-family:Arial,Helvetica,sans-serif;color:#173d2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffbf5;border:1px solid #efd6b8;border-radius:24px">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:22px;font-weight:800;letter-spacing:-0.5px">papu<span style="color:#ff7938">pay</span></p>
<p style="margin:0 0 28px;font-size:16px;line-height:1.55">${escapeHtml(intro)}</p>
${codeBlock}<p style="margin:0 0 28px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#ff762f;color:#173d2b;font-weight:700;text-decoration:none;padding:14px 26px;border-radius:999px">${escapeHtml(button)}</a></p>
<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#46594e">${escapeHtml(footer)}</p>
<p dir="ltr" style="margin:0;font-size:12px;line-height:1.5;color:#46594e;word-break:break-all">${escapeHtml(url)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
};

interface EmailBody {
  text: string;
  html: string;
}

const deliver = async (
  to: string,
  subject: string,
  body: EmailBody,
  url: string,
  campaign: string,
) => {
  if (!transactionalEmailConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("Account email is not configured.");
    // Local development without Mailjet keys: print the link instead of sending it.
    console.info(`\n[papupay] ${campaign} for ${to}:\n${url}\n`);
    return;
  }
  await sendTransactionalEmail({ to, subject, ...body, campaign });
};

export const sendLoginEmail = (to: string, locale: Locale, url: string, code: string) => {
  const t = copy[locale];
  return deliver(
    to,
    t.loginSubject(code),
    layout(locale, t.loginIntro, t.loginButton, url, t.loginIgnore, {
      label: t.loginCodeLabel,
      value: code,
    }),
    `${url}\n(code ${code})`,
    "papupay_sign_in",
  );
};

export const sendInvitationEmail = (
  to: string,
  locale: Locale,
  url: string,
  organization: string,
  role: keyof (typeof copy)["en"]["roles"],
) => {
  const t = copy[locale];
  return deliver(
    to,
    t.inviteSubject(organization),
    layout(locale, t.inviteIntro(organization, t.roles[role]), t.inviteButton, url, t.inviteExpiry),
    url,
    "papupay_invitation",
  );
};
