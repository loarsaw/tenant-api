
import nodemailer, { Transporter, SentMessageInfo } from 'nodemailer';
import { env } from '../config/env';

let _transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (_transporter) return _transporter;

  _transporter = nodemailer.createTransport({
    host:   env.SMTP_HOST,
    port:   env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 10_000,
    greetingTimeout:   5_000,
    socketTimeout:     10_000,
  });

  return _transporter;
}


export interface MailOptions {
  to:      string;
  subject: string;
  html:    string;
  text?:   string;  
  
}

export interface SendResult {
  messageId:  string;
  previewUrl: string | null;  
}


export async function sendMail(options: MailOptions): Promise<SendResult> {
  const transporter = getTransporter();

  const info: SentMessageInfo = await transporter.sendMail({
    from:    env.EMAIL_FROM,
    to:      options.to,
    subject: options.subject,
    html:    options.html,
    text:    options.text ?? stripHtml(options.html),
  });

  
  const previewUrl = nodemailer.getTestMessageUrl(info) || null;

  if (previewUrl) {
    console.log(`[mailer] Preview URL: ${previewUrl}`);
  }

  console.log(`[mailer] Message sent: ${info.messageId} → ${options.to}`);

  return {
    messageId: info.messageId as string,
    previewUrl: typeof previewUrl === 'string' ? previewUrl : null,
  };
}

export async function verifyMailer(): Promise<boolean> {
  try {
    await getTransporter().verify();
    return true;
  } catch {
    return false;
  }
}





function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}