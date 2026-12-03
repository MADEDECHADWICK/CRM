import nodemailer from "nodemailer";
import { prisma } from "./prisma";
import { renderNotificationEmail } from "./emailTemplates";

type Transporter = ReturnType<typeof nodemailer.createTransport>;

let transporter: Transporter | null = null;
let warnedUnconfigured = false;

function smtpConfig() {
  const host = process.env.SMTP_HOST?.trim() || "";
  const user = process.env.SMTP_USER?.trim() || "";
  const pass = process.env.SMTP_PASS ?? "";
  const fromEmail = process.env.SMTP_FROM_EMAIL?.trim() || user;
  const fromName = process.env.SMTP_FROM_NAME?.trim() || "Ronalds Africa CRM";
  const port = Number(process.env.SMTP_PORT ?? 587);
  const secure = String(process.env.SMTP_SECURE ?? "false").toLowerCase() === "true";
  return { host, user, pass, fromEmail, fromName, port, secure };
}

export function isSmtpConfigured(): boolean {
  const config = smtpConfig();
  return Boolean(config.host && config.user && config.pass && config.fromEmail);
}

function getTransporter(): Transporter {
  if (transporter) return transporter;
  const config = smtpConfig();
  transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
  });
  return transporter;
}

export async function processEmailQueue(limit = 30): Promise<{ sent: number; failed: number; skipped: boolean }> {
  if (!isSmtpConfigured()) {
    if (!warnedUnconfigured) {
      console.warn("[email] SMTP is not configured; notifications stay pending until SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM_EMAIL are set.");
      warnedUnconfigured = true;
    }
    return { sent: 0, failed: 0, skipped: true };
  }

  const rows = await prisma.notification.findMany({
    where: {
      emailSentAt: null,
      emailAttempts: { lt: 5 },
      user: { isActive: true },
    },
    include: { user: { select: { email: true, name: true } } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  const config = smtpConfig();

  for (const row of rows) {
    try {
      const rendered = renderNotificationEmail({
        type: row.type,
        title: row.title,
        body: row.body,
        userName: row.user.name,
        entityType: row.entityType,
        entityId: row.entityId,
      });
      await getTransporter().sendMail({
        from: { name: config.fromName, address: config.fromEmail },
        to: row.user.email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
      await prisma.notification.update({
        where: { id: row.id },
        data: {
          emailSentAt: new Date(),
          emailError: null,
          deliveredAt: row.deliveredAt ?? new Date(),
          status: "DELIVERED",
        },
      });
      sent += 1;
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "Unknown SMTP error";
      await prisma.notification.update({
        where: { id: row.id },
        data: {
          emailAttempts: { increment: 1 },
          emailError: message.slice(0, 1000),
        },
      });
      console.error(`[email] delivery failed for notification ${row.id}:`, message);
    }
  }

  return { sent, failed, skipped: false };
}
