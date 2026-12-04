import type {
  CoinPurchaseStatus,
  ImageStatus,
  ReportReason,
  ReportStatus,
  UserRole,
} from '@app/shared';

/** Etiqueta y estilo de cada estado (chip de planilla). */
interface Chip {
  label: string;
  className: string;
}

export const IMAGE_STATUS: Record<ImageStatus, Chip> = {
  PUBLISHED: { label: 'Publicada', className: 'bg-ok-soft text-ok' },
  HIDDEN: { label: 'Oculta', className: 'bg-paper-sunken text-ink-soft' },
  PROCESSING: { label: 'Procesando', className: 'bg-club-soft text-club-deep' },
  REMOVED: { label: 'Retirada', className: 'bg-danger-soft text-danger' },
};

export const PURCHASE_STATUS: Record<CoinPurchaseStatus, Chip> = {
  PENDING: { label: 'Pendiente', className: 'bg-club-soft text-club-deep' },
  PAID: { label: 'Acreditada', className: 'bg-ok-soft text-ok' },
  FAILED: { label: 'Fallida', className: 'bg-paper-sunken text-ink-soft' },
  REFUNDED: { label: 'Devuelta', className: 'bg-danger-soft text-danger' },
};

export const REPORT_STATUS: Record<ReportStatus, Chip> = {
  OPEN: { label: 'Abierta', className: 'bg-club-soft text-club-deep' },
  RESOLVED: { label: 'Foto retirada', className: 'bg-danger-soft text-danger' },
  DISMISSED: { label: 'Descartada', className: 'bg-paper-sunken text-ink-soft' },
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
  'wallet.adjust': 'Ajustó coins',
  'package.create': 'Creó un paquete',
  'package.update': 'Editó un paquete',
  'purchase.approve': 'Aprobó una transferencia',
  'purchase.reject': 'Rechazó una transferencia',
};

/** Texto de una acción del registro. Si es una acción nueva, se muestra el código tal cual. */
export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

const dateTime = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
