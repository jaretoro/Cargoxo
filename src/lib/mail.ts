// Outgoing mail. With EMAIL_FROM and SMTP_URL set it goes out over SMTP;
// password reset is the only flow that sends anything so far.
//
// Without them, development writes the whole message to the server log so
// the reset flow can be clicked through locally. Production logs only that
// a message was dropped: the body holds a live reset link, and hosted logs
// are readable by everyone on the hosting team, so logging it there would
// hand them a way into any account.

import nodemailer, { type Transporter } from "nodemailer";

export type Mail = {
  to: string;
  subject: string;
  text: string;
};

export function isMailConfigured(): boolean {
  return Boolean(process.env.EMAIL_FROM && process.env.SMTP_URL);
}

export async function sendMail(mail: Mail): Promise<void> {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        `Email not sent: EMAIL_FROM / SMTP_URL aren't configured. Dropped "${mail.subject}" to ${mail.to}.`,
      );
      return;
    }
    console.log(
      [
        "",
        "──────────── EMAIL (not sent — no provider configured) ────────────",
        `To:      ${mail.to}`,
        `Subject: ${mail.subject}`,
        "",
        mail.text,
        "───────────────────────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
    return;
  }

  // Any provider that speaks SMTP works (Resend, Postmark, Brevo, SES, …):
  // SMTP_URL is e.g. "smtps://user:pass@smtp.example.com:465". A failure
  // propagates rather than being swallowed, so a misconfigured provider
  // shows up as an error instead of a reset flow that silently does nothing.
  await getTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
  });
}

let transport: Transporter | undefined;

function getTransport(): Transporter {
  transport ??= nodemailer.createTransport(process.env.SMTP_URL);
  return transport;
}
