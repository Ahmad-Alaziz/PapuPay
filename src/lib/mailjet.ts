import "server-only";

const MAILJET_SEND_URL = "https://api.mailjet.com/v3.1/send";

interface ContactEmail {
  name?: string;
  email: string;
  message: string;
  locale: string;
}

interface MailjetConfig {
  apiKey: string;
  secretKey: string;
  sender: string;
  recipients: string[];
}

export class MailjetConfigError extends Error {}

/** Who receives the website's contact form unless CONTACT_RECIPIENTS says otherwise. */
const defaultRecipients = ["emiguel.dev@gmail.com", "aha.k.aziz@gmail.com"];

const readConfig = (): MailjetConfig => {
  const apiKey = process.env.MAILJET_API_KEY;
  const secretKey = process.env.MAILJET_SECRET_KEY;
  // The same verified sender as the dashboard's account emails, unless one is set for the website.
  const sender = process.env.MAILJET_SENDER_EMAIL || process.env.MAILJET_ACCOUNT_SENDER_EMAIL;
  const configured = (process.env.CONTACT_RECIPIENTS ?? "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
  const recipients = configured.length ? configured : defaultRecipients;

  if (!apiKey || !secretKey || !sender) {
    throw new MailjetConfigError(
      "Missing MAILJET_API_KEY, MAILJET_SECRET_KEY or a sender (MAILJET_SENDER_EMAIL / MAILJET_ACCOUNT_SENDER_EMAIL).",
    );
  }
  return { apiKey, secretKey, sender, recipients };
};

const escapeHtml = (value: string): string => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

/** Sends a contact form submission to CONTACT_RECIPIENTS via the Mailjet Send API v3.1. */
export const sendContactEmail = async ({
  name,
  email,
  message,
  locale,
}: ContactEmail): Promise<void> => {
  const config = readConfig();
  const from = name ? `${name} <${email}>` : email;
  const subject = `PapuPay contact form: ${name || email}`;

  const text = [`From: ${from}`, `Language: ${locale}`, "", message].join("\n");
  const html = `
    <p><strong>From:</strong> ${escapeHtml(name || "(no name)")} &lt;${escapeHtml(email)}&gt;</p>
    <p><strong>Language:</strong> ${escapeHtml(locale)}</p>
    <hr />
    <p style="white-space:pre-wrap">${escapeHtml(message)}</p>
  `;

  const response = await fetch(MAILJET_SEND_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.secretKey}`).toString("base64")}`,
    },
    body: JSON.stringify({
      Messages: [
        {
          From: { Email: config.sender, Name: "PapuPay website" },
          To: config.recipients.map((address) => ({ Email: address })),
          ReplyTo: { Email: email, ...(name ? { Name: name } : {}) },
          Subject: subject,
          TextPart: text,
          HTMLPart: html,
          CustomCampaign: "papupay_contact_form",
        },
      ],
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const result = (await response.json().catch(() => null)) as {
    Messages?: { Status?: string }[];
  } | null;

  if (!response.ok || result?.Messages?.[0]?.Status !== "success") {
    throw new Error(`Mailjet send failed with HTTP ${response.status}`);
  }
};

interface TransactionalEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Mailjet campaign name, for grouping stats in the Mailjet dashboard. */
  campaign: string;
}

/** Whether account emails (sign-in links, invitations) can be sent. */
export const transactionalEmailConfigured = () => {
  return Boolean(
    process.env.MAILJET_API_KEY &&
    process.env.MAILJET_SECRET_KEY &&
    (process.env.MAILJET_ACCOUNT_SENDER_EMAIL || process.env.MAILJET_SENDER_EMAIL),
  );
};

/**
 * Sends one email to one recipient, such as a sign-in link or an invitation.
 * Uses MAILJET_ACCOUNT_SENDER_EMAIL when set, otherwise MAILJET_SENDER_EMAIL.
 */
export const sendTransactionalEmail = async ({
  to,
  subject,
  text,
  html,
  campaign,
}: TransactionalEmail) => {
  const apiKey = process.env.MAILJET_API_KEY;
  const secretKey = process.env.MAILJET_SECRET_KEY;
  const sender = process.env.MAILJET_ACCOUNT_SENDER_EMAIL || process.env.MAILJET_SENDER_EMAIL;
  if (!apiKey || !secretKey || !sender) {
    throw new MailjetConfigError(
      "Missing MAILJET_API_KEY, MAILJET_SECRET_KEY or MAILJET_SENDER_EMAIL.",
    );
  }

  const response = await fetch(MAILJET_SEND_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${Buffer.from(`${apiKey}:${secretKey}`).toString("base64")}`,
    },
    body: JSON.stringify({
      Messages: [
        {
          From: { Email: sender, Name: "PapuPay" },
          To: [{ Email: to }],
          Subject: subject,
          TextPart: text,
          HTMLPart: html,
          CustomCampaign: campaign,
          // Sign-in links must not be rewritten by click tracking.
          TrackClicks: "disabled",
          TrackOpens: "disabled",
        },
      ],
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const result = (await response.json().catch(() => null)) as {
    Messages?: { Status?: string }[];
  } | null;
  if (!response.ok || result?.Messages?.[0]?.Status !== "success") {
    throw new Error(`Mailjet send failed with HTTP ${response.status}`);
  }
};

export { escapeHtml };
