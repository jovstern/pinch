import type { Language } from "@pinch/shared";
import type { Logger } from "pino";
import type { Config } from "./config.ts";

// Email (design §8.3, D33): the password reset's, through Resend. One request to its API, no SDK,
// as google.ts.
const RESEND_URL = "https://api.resend.com/emails";

export type Email = { to: string; subject: string; text: string; html: string };

// What the routes need: send one email, or throw. A dependency of createApp, so a test passes a
// fake that keeps what was sent.
export type SendEmail = (email: Email) => Promise<void>;

// Resend when the config has its key. Without one nothing is sent: in development the email is
// logged instead, link and all, so a reset can be tried on the laptop; elsewhere a warning, once.
export function sendEmailFromConfig(config: Config, logger: Logger): SendEmail | undefined {
  const apiKey = config.RESEND_API_KEY;
  if (apiKey) return (email) => sendWithResend(apiKey, config.EMAIL_FROM, email);
  if (config.NODE_ENV === "development") {
    return (email) => {
      logger.info({ to: email.to, text: email.text }, "no RESEND_API_KEY: the email, not sent");
      return Promise.resolve();
    };
  }
  // In production a missing key would otherwise go unnoticed: every reset answers 202, and no
  // email ever leaves.
  logger.warn("no RESEND_API_KEY: password reset emails won't be sent");
  return undefined;
}

async function sendWithResend(apiKey: string, from: string, { to, subject, text, html }: Email) {
  const response = await fetch(RESEND_URL, {
    method: "POST",
    // The request has already been answered (POST /forgot answers first): a hung send shouldn't
    // stay open for long either.
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  });
  // Resend's error says what's wrong (a domain not verified, the day's limit); it never holds the
  // email's text, so it may be logged.
  if (!response.ok) {
    throw new Error(`Resend answered ${String(response.status)}: ${await response.text()}`);
  }
}

// The reset email, in the account's language (§16.7), its two texts side by side as the client's
// locales are. Pinch stays in English inside Hebrew (D46). The link is ours (PUBLIC_URL and a
// base64url token), so it needs no escaping in the HTML.
const RESET_TEXT = {
  en: {
    subject: "Set a new password for Pinch",
    asked: "Someone asked to set a new password for your Pinch account. Set it here:",
    button: "Set a new password",
    once: "It works once, for an hour. If you didn't ask, ignore this email.",
  },
  he: {
    subject: "הגדרת סיסמה חדשה ל-Pinch",
    asked: "התקבלה בקשה להגדיר סיסמה חדשה לחשבון שלך ב-Pinch. אפשר להגדיר אותה כאן:",
    button: "הגדרת סיסמה חדשה",
    once: "הקישור עובד פעם אחת, במשך שעה. אם לא ביקשת, אפשר להתעלם מהמייל הזה.",
  },
} satisfies Record<Language, Record<string, string>>;

export function resetEmail(to: string, language: Language, link: string): Email {
  const words = RESET_TEXT[language];
  const dir = language === "he" ? "rtl" : "ltr";
  return {
    to,
    subject: words.subject,
    text: `${words.asked}\n\n${link}\n\n${words.once}`,
    html: `<div dir="${dir}" lang="${language}" style="font-family: system-ui, sans-serif; font-size: 16px; line-height: 1.5">
<p>${words.asked}</p>
<p><a href="${link}" dir="ltr" style="font-weight: 600">${words.button}</a></p>
<p dir="ltr" style="font-size: 13px; color: #666">${link}</p>
<p>${words.once}</p>
</div>`,
  };
}
