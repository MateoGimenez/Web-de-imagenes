import type { MailMessage } from '../../lib/mailer.js';

// Plantillas de texto simples. El diseño de los emails se puede mejorar en la etapa 6.

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildMessage(to: string, subject: string, lines: string[], link?: string): MailMessage {
  const text = [...lines, ...(link ? ['', link] : [])].join('\n');
  const htmlLines = lines.map((line) => `<p>${escapeHtml(line)}</p>`);
  const htmlLink = link ? `<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>` : '';
  return { to, subject, text, html: [...htmlLines, htmlLink].join('\n') };
}

export function verificationEmail(to: string, appUrl: string, token: string): MailMessage {
  return buildMessage(
    to,
    'Confirmá tu email',
    ['Hola. Para confirmar tu email abrí este enlace (vence en 24 horas):'],
    `${appUrl}/verificar-email?token=${token}`,
  );
}

/** Se envía cuando alguien intenta registrarse con un email que ya tiene cuenta. */
export function alreadyRegisteredEmail(to: string, appUrl: string): MailMessage {
  return buildMessage(
    to,
    'Ya tenés una cuenta',
    [
      'Alguien intentó crear una cuenta con este email, pero ya estás registrado.',
      'Si fuiste vos, iniciá sesión. Si no recordás la contraseña, podés recuperarla acá:',
    ],
    `${appUrl}/recuperar-clave`,
  );
}

export function passwordResetEmail(to: string, appUrl: string, token: string): MailMessage {
  return buildMessage(
    to,
    'Restablecé tu contraseña',
    [
      'Recibimos un pedido para restablecer tu contraseña. El enlace vence en 1 hora.',
      'Si no lo pediste vos, ignorá este email: tu contraseña no cambia.',
    ],
    `${appUrl}/restablecer-clave?token=${token}`,
  );
}

/**
 * Aviso de contraseña cambiada. Con `keptCurrentSession` (cambio desde "Mi cuenta") la sesión
 * de quien la cambió sigue abierta; con el enlace de recuperación se cierran todas.
 */
export function passwordChangedEmail(to: string, keptCurrentSession = false): MailMessage {
  return buildMessage(to, 'Tu contraseña cambió', [
    keptCurrentSession
      ? 'Tu contraseña se cambió desde "Mi cuenta" y se cerraron tus sesiones en los otros dispositivos.'
      : 'Tu contraseña se cambió y se cerraron todas tus sesiones.',
    'Si no fuiste vos, restablecé tu contraseña con "Olvidé mi contraseña" y escribinos de inmediato.',
  ]);
}
