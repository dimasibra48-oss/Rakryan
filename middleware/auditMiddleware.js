import { query } from '../config/database.js';

/**
 * Mencatat riwayat aktivitas ke tabel audit_logs
 * Aksi: LOGIN, LOGOUT, BOOKING, BAYAR, BATAL, SELESAI, EXPORT, FIELD_MGMT, USER_MGMT
 */
export const createAuditLog = async ({ actor, action, activity, userId = null }) => {
  try {
    const sql = `
      INSERT INTO audit_logs (user_id, actor, action, activity, created_at)
      VALUES (?, ?, ?, ?, NOW())
    `;
    await query(sql, [userId, actor, action, activity]);
  } catch (error) {
    console.error('[Audit Log Error]', error.message);
  }
};
