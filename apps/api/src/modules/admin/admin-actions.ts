import type { Tx } from '../coins/ledger.js';

/** Acciones que quedan en el registro del admin (`admin_actions`, de solo agregar). */
export type AdminActionName =
  | 'image.remove'
  | 'image.restore'
  | 'image.view_original'
  | 'report.dismiss'
  | 'report.resolve'
  | 'creator.suspend'
  | 'creator.reactivate'
  | 'wallet.adjust'
  | 'package.create'
  | 'package.update'
  | 'purchase.approve'
  | 'purchase.reject';

export type AdminTargetType = 'image' | 'report' | 'creator' | 'user' | 'package' | 'purchase';

export interface AdminActionRecord {
  adminId: string;
  action: AdminActionName;
  targetType: AdminTargetType;
  targetId: string;
  note?: string | null;
}

/** Anota una acción del admin. Se llama dentro de la misma transacción que el cambio. */
export async function recordAction(tx: Tx, record: AdminActionRecord): Promise<void> {
  await tx.adminAction.create({
    data: {
      adminId: record.adminId,
      action: record.action,
      targetType: record.targetType,
      targetId: record.targetId,
      note: record.note ?? null,
    },
  });
}
