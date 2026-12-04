/**
 * Código corto de un pedido (últimos 8 caracteres del id, en mayúsculas): lo ve el cliente en
 * su comprobante y el admin en el panel, para hablar del mismo pedido por WhatsApp.
 */
export const orderCode = (id: string) => id.replaceAll('-', '').slice(-8).toUpperCase();
