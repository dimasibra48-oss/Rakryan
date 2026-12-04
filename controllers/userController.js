import bcrypt from 'bcryptjs';
import { query } from '../config/database.js';
import { createAuditLog } from '../middleware/auditMiddleware.js';

// b & i. Admin mengelola data user: Ambil daftar pengguna dengan pagination & filter
export const getAllUsers = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.max(1, parseInt(req.query.limit || '10', 10));
    const offset = (page - 1) * limit;

    const { role, active, search } = req.query;

    let whereClauses = [];
    let params = [];

    if (role) {
      whereClauses.push('role = ?');
      params.push(role);
    }
    if (active !== undefined && active !== '') {
      whereClauses.push('active = ?');
      params.push(active === 'true' || active === '1' ? 1 : 0);
    }
    if (search) {
      whereClauses.push('(username LIKE ? OR name LIKE ? OR email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) as total FROM users ${whereSql}`;
    const countRes = await query(countSql, params);
    const total = countRes[0]?.total || 0;

    const sql = `
      SELECT id, username, name, email, phone, role, active, created_at
      FROM users
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `;

    const users = await query(sql, [...params, limit, offset]);

    return res.json({
      ok: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      data: users.map((u) => ({ ...u, active: Boolean(u.active) })),
    });
  } catch (error) {
    console.error('[getAllUsers Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil data user.' });
  }
};

// b. Admin membuat user baru (misal membuat akun Petugas atau Admin baru)
export const createUser = async (req, res) => {
  try {
    const { username, name, email, phone, password, role = 'petugas', active = true } = req.body;

    if (!username || !password || !name) {
      return res.status(400).json({ ok: false, message: 'Username, nama, dan kata sandi wajib diisi.' });
    }

    const existing = await query('SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1', [username, email || '']);
    if (existing.length > 0) {
      return res.status(400).json({ ok: false, message: 'Username atau email sudah digunakan.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const prefix = { penyewa: 'PNY', petugas: 'PTG', admin: 'ADM' }[role] || 'USR';
    const countRows = await query('SELECT COUNT(*) as total FROM users WHERE role = ?', [role]);
    const nextNum = (countRows[0]?.total || 0) + 1;
    const width = role === 'penyewa' ? 5 : 2;
    const userId = `USR-${prefix}-${String(nextNum).padStart(width, '0')}`;

    await query(
      `INSERT INTO users (id, username, name, email, phone, password, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [userId, username, name, email || null, phone || null, hashedPassword, role, active ? 1 : 0]
    );

    await createAuditLog({
      actor: `${req.user.name} (${req.user.role})`,
      action: 'USER_MGMT',
      activity: `Admin membuat user baru: ${username} (${role})`,
      userId: req.user.id,
    });

    return res.status(201).json({
      ok: true,
      message: 'User berhasil dibuat.',
      data: { id: userId, username, name, email, role, active },
    });
  } catch (error) {
    console.error('[createUser Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal membuat user baru.' });
  }
};

// b. Admin mengupdate data user
export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, role, active, password } = req.body;

    const existing = await query('SELECT * FROM users WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ ok: false, message: 'User tidak ditemukan.' });
    }

    let updateFields = ['name = ?', 'email = ?', 'phone = ?', 'role = ?', 'active = ?'];
    let params = [
      name ?? existing[0].name,
      email ?? existing[0].email,
      phone ?? existing[0].phone,
      role ?? existing[0].role,
      active !== undefined ? (active ? 1 : 0) : existing[0].active,
    ];

    if (password && password.length >= 8) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      updateFields.push('password = ?');
      params.push(hashedPassword);
    }

    params.push(id);
    const sql = `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`;
    await query(sql, params);

    await createAuditLog({
      actor: `${req.user.name} (${req.user.role})`,
      action: 'USER_MGMT',
      activity: `Admin memperbarui user ${existing[0].username} (${id})`,
      userId: req.user.id,
    });

    return res.json({ ok: true, message: 'Data user berhasil diperbarui.' });
  } catch (error) {
    console.error('[updateUser Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal memperbarui data user.' });
  }
};

// b. Admin toggle status user (aktif / nonaktif)
export const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await query('SELECT id, username, active FROM users WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ ok: false, message: 'User tidak ditemukan.' });
    }

    const newStatus = existing[0].active ? 0 : 1;
    await query('UPDATE users SET active = ? WHERE id = ?', [newStatus, id]);

    await createAuditLog({
      actor: `${req.user.name} (${req.user.role})`,
      action: 'USER_MGMT',
      activity: `Admin mengubah status user ${existing[0].username} menjadi ${newStatus ? 'Aktif' : 'Nonaktif'}`,
      userId: req.user.id,
    });

    return res.json({
      ok: true,
      message: `Status user berhasil diubah menjadi ${newStatus ? 'Aktif' : 'Nonaktif'}.`,
      active: Boolean(newStatus),
    });
  } catch (error) {
    console.error('[toggleUserStatus Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengubah status user.' });
  }
};
