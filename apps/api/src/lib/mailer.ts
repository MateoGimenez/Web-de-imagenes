import nodemailer from 'nodemailer';
import type { Env } from '../config/env.js';
import type { Logger } from './logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Envío de emails. Interfaz chica para poder cambiar el proveedor o usar uno falso en tests. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

type MailerEnv = Pick<
  Env,
  | 'MAIL_TRANSPORT'
  | 'MAIL_FROM'
  | 'SMTP_HOST'
  | 'SMTP_PORT'
  | 'SMTP_SECURE'
  | 'SMTP_USER'
  | 'SMTP_PASS'
>;

export function createMailer(env: MailerEnv, logger: Logger): Mailer {
  if (env.MAIL_TRANSPORT === 'console') return createConsoleMailer(logger);

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    ...(env.SMTP_USER && { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } }),
  });

  return {
    async send(message) {
      await transport.sendMail({ from: env.MAIL_FROM, ...message });
    },
  };
}

/** Solo para desarrollo sin Docker: muestra el email en los logs en vez de enviarlo. */
function createConsoleMailer(logger: Logger): Mailer {
  return {
    send(message) {
      logger.info(
        { to: message.to, subject: message.subject },
        `📧 Email (no enviado, MAIL_TRANSPORT=console):\n${message.text}`,
      );
      return Promise.resolve();
    },
  };
}
