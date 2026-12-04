import type { ImageStatus, OrderStatus, ReportReason, ReportStatus, UserRole } from '@app/shared';

/** Etiqueta y estilo de cada estado (chip de planilla). */
interface Chip {
  label: string;
  className: string;
}

export const IMAGE_STATUS: Record<ImageStatus, Chip> = {
  PUBLISHED: { label: 'Publicada', className: 'border-ok/45 text-ok' },
  HIDDEN: { label: 'Oculta', className: 'border-line text-ink-soft' },
  PROCESSING: { label: 'Procesando', className: 'border-ink text-ink' },
  REMOVED: { label: 'Retirada', className: 'border-danger/50 text-danger' },
};

export const ORDER_STATUS: Record<OrderStatus, Chip & { help: string }> = {
  PENDING: {
    label: 'Esperando el pago',
    className: 'border-ink text-ink',
    help: 'Se abrió el pago en Mercado Pago y todavía no se confirmó.',
  },
  PAID: {
    label: 'Pagado',
    className: 'border-ok/45 text-ok',
    help: 'Mercado Pago aprobó el pago: las fotos ya están en la cuenta del comprador.',
  },
  FAILED: {
    label: 'Rechazado',
    className: 'border-line text-ink-soft',
    help: 'El pago no se aprobó o se abandonó. No se entregó nada.',
  },
  REFUNDED: {
    label: 'Devuelto',
    className: 'border-danger/50 text-danger',
    help: 'Se devolvió la plata o hubo un contracargo: las fotos se quitaron de la cuenta.',
  },
};

export const REPORT_STATUS: Record<ReportStatus, Chip> = {
  OPEN: { label: 'Abierta', className: 'border-ink text-ink' },
  RESOLVED: { label: 'Foto retirada', className: 'border-danger/50 text-danger' },
  DISMISSED: { label: 'Descartada', className: 'border-line text-ink-soft' },
};

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  privacy: 'Aparezco yo o alguien sin permiso',
  copyright: 'Es mía o de otra persona (derechos de autor)',
  inappropriate: 'Contenido inapropiado',
  other: 'Otro motivo',
};

/** Versión corta para la planilla de denuncias. */
export const REPORT_REASON_SHORT: Record<ReportReason, string> = {
  privacy: 'Privacidad',
  copyright: 'Derechos de autor',
  inappropriate: 'Inapropiada',
  other: 'Otro',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  USER: 'Usuario',
  CREATOR: 'Fotógrafo',
  ADMIN: 'Admin',
};

const ACTION_LABELS: Record<string, string> = {
  'image.remove': 'Retiró una foto',
  'image.restore': 'Restauró una foto',
  'image.view_original': 'Abrió un original',
  'report.dismiss': 'Descartó una denuncia',
  'report.resolve': 'Retiró una foto denunciada',
  'creator.suspend': 'Suspendió a un fotógrafo',
  'creator.reactivate': 'Reactivó a un fotógrafo',
};

/** Texto de una acción del registro. Si es una acción nueva, se muestra el código tal cual. */
export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

const dateTime = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
