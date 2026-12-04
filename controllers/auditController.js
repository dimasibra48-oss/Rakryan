import { query } from '../config/database.js';

/**
 * h & i + Nilai Tambahan:
 * Admin melihat riwayat Audit Log dengan server-side search, sort, dan pagination/infinite scroll.
 */
export const getAuditLogs = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.max(1, parseInt(req.query.limit || '15', 10));
    const offset = (page - 1) * limit;

    const { action, search, sortBy = 'created_at', sortOrder = 'DESC', startDate, endDate } = req.query;

    let whereClauses = [];
    let params = [];

    // Filter Aksi
    if (action) {
      whereClauses.push('action = ?');
      params.push(action);
    }

    // Server-Side Search (Pencarian multi-kolom)
    if (search && search.trim()) {
      whereClauses.push('(actor LIKE ? OR activity LIKE ? OR action LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    // Filter Rentang Tanggal
    if (startDate && endDate) {
      whereClauses.push('DATE(created_at) BETWEEN ? AND ?');
      params.push(startDate, endDate);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Hitung total data untuk pagination / infinite scroll
    const countSql = `SELECT COUNT(*) as total FROM audit_logs ${whereSql}`;
    const countRes = await query(countSql, params);
    const total = countRes[0]?.total || 0;
    const totalPages = Math.ceil(total / limit);

    // Server-Side Sort dengan whitelist proteksi SQL Injection
    const validSortFields = {
      id: 'id',
      created_at: 'created_at',
      action: 'action',
      actor: 'actor',
    };
    const sortField = validSortFields[sortBy] || 'created_at';
    const sortDirection = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    // Ambil data dengan LIMIT dan OFFSET
    const sql = `
      SELECT id, user_id, actor, action, activity, created_at
      FROM audit_logs
      ${whereSql}
      ORDER BY ${sortField} ${sortDirection}
      LIMIT ? OFFSET ?
    `;

    const logs = await query(sql, [...params, limit, offset]);

    return res.json({
      ok: true,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      sorting: {
        sortBy: sortField,
        sortOrder: sortDirection,
      },
      data: logs,
    });
  } catch (error) {
    console.error('[getAuditLogs Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil riwayat audit log.' });
  }
};
