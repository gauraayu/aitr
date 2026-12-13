/**
 * Optional email delivery via institution SMTP (SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM).
 * Uses nodemailer only if installed and configured; otherwise returns false (no fake "sent").
 */
export async function sendMail(to: string, subject: string, text: string, attachments?: { filename: string; content: Buffer }[]): Promise<boolean> {
  if (!process.env.SMTP_HOST) return false;
  try {
    const nm: any = await import('nodemailer');
    const t = nm.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await t.sendMail({ from: process.env.SMTP_FROM ?? process.env.SMTP_USER, to, subject, text, attachments });
    return true;
  } catch (e: any) {
    console.error('[mail] failed:', e.message);
    return false;
  }
}
