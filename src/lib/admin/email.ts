interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

async function sendViaResend(options: SendEmailOptions): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const fromEmail = process.env.EMAIL_FROM || "noreply@ovk-miner.com";

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: options.to,
        subject: options.subject,
        html: options.html,
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error("RESEND_ERROR:", {
        status: response.status,
        body: text.substring(0, 200),
      });
    }

    return response.ok;
  } catch (err) {
    console.error("RESEND_EXCEPTION:", err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function sendViaSMTP(options: SendEmailOptions): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const fromEmail = process.env.EMAIL_FROM;

  if (!host || !port || !user || !pass || !fromEmail) return false;

  try {
    let nodemailer: typeof import("nodemailer").default;
    try {
      nodemailer = require("nodemailer");
    } catch {
      console.error("nodemailer not installed - run: npm install nodemailer");
      return false;
    }

    const transporter = nodemailer.createTransport({
      host,
      port: parseInt(port, 10),
      secure: parseInt(port, 10) === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: fromEmail,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });

    return true;
  } catch {
    return false;
  }
}

export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  if (process.env.RESEND_API_KEY) {
    return sendViaResend(options);
  }

  if (process.env.SMTP_HOST) {
    return sendViaSMTP(options);
  }

  console.error("No email provider configured");
  return false;
}

export function generateOTPEmailHTML(code: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f1419; color: #e7e9ea; padding: 40px; }
    .container { max-width: 400px; margin: 0 auto; background: #1a1f26; border-radius: 12px; padding: 32px; }
    .logo { font-size: 24px; font-weight: bold; color: #22c55e; margin-bottom: 24px; }
    .code { font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #22c55e; background: #0f1419; padding: 16px 24px; border-radius: 8px; text-align: center; margin: 24px 0; }
    .text { color: #9ca3af; font-size: 14px; line-height: 1.5; }
    .footer { margin-top: 24px; font-size: 12px; color: #6b7280; }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">OVK Miner Admin</div>
    <p class="text">Your verification code for admin panel access:</p>
    <div class="code">${code}</div>
    <p class="text">This code is valid for 10 minutes. Do not share it with anyone.</p>
    <div class="footer">If you did not request this code, ignore this email.</div>
  </div>
</body>
</html>
`;
}
