/**
 * Código corto de una compra (últimos 8 caracteres del id, en mayúsculas). Lo pone el cliente
 * en el concepto de la transferencia y lo ve el admin en el panel para identificarla.
 */
export const purchaseCode = (id: string) => id.replaceAll('-', '').slice(-8).toUpperCase();
