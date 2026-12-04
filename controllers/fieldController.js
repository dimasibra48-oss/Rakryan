import { query } from '../config/database.js';
import { createAuditLog } from '../middleware/auditMiddleware.js';

// Ambil semua data lapangan (dapat diakses oleh semua role / publik untuk jadwal)
export const getAllFields = async (req, res) => {
  try {
    const { status } = req.query;
    let sql = 'SELECT * FROM fields';
    const params = [];

    if (status) {
      sql += ' WHERE status = ?';
      params.push(status);
    }
    sql += ' ORDER BY id ASC';

    const fields = await query(sql, params);
    return res.json({ ok: true, data: fields });
  } catch (error) {
    console.error('[getAllFields Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil data lapangan.' });
  }
};

// Ambil detail satu lapangan
export const getFieldById = async (req, res) => {
  try {
    const { id } = req.params;
    const fields = await query('SELECT * FROM fields WHERE id = ?', [id]);
    if (fields.length === 0) {
      return res.status(404).json({ ok: false, message: 'Lapangan tidak ditemukan.' });
    }
    return res.json({ ok: true, data: fields[0] });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error.message });
  }
};

// b. Admin mengelola data lapangan: Tambah lapangan baru
export const createField = async (req, res) => {
  try {
    const { id, name, type, price, open_hour, close_hour, status, info } = req.body;

    if (!name || !type || !price) {
      return res.status(400).json({ ok: false, message: 'Nama, jenis, dan tarif per jam wajib diisi.' });
    }

    // Generate custom id jika tidak disediakan (misal LPG-05)
    let fieldId = id;
    if (!fieldId) {
      const countRows = await query('SELECT COUNT(*) as total FROM fields');
      const nextNum = (countRows[0]?.total || 0) + 1;
      fieldId = `LPG-${String(nextNum).padStart(2, '0')}`;
    }

    await query(
      `INSERT INTO fields (id, name, type, price, open_hour, close_hour, status, info, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        fieldId,
        name,
        type,
        parseFloat(price),
        parseInt(open_hour || 8, 10),
        parseInt(close_hour || 22, 10),
        status || 'Aktif',
        info || '',
      ]
    );

    const actor = req.user ? `${req.user.name} (${req.user.role})` : 'Admin';
    await createAuditLog({
      actor,
      action: 'FIELD_MGMT',
      activity: `Tambah lapangan baru ${fieldId}: ${name} (${type})`,
      userId: req.user?.id,
    });

    return res.status(201).json({
      ok: true,
      message: 'Lapangan berhasil ditambahkan.',
      data: { id: fieldId, name, type, price, status: status || 'Aktif' },
    });
  } catch (error) {
    console.error('[createField Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal menambahkan lapangan.' });
  }
};

// b. Admin mengelola data lapangan: Update data lapangan
export const updateField = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, type, price, open_hour, close_hour, status, info } = req.body;

    const existing = await query('SELECT * FROM fields WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ ok: false, message: 'Lapangan tidak ditemukan.' });
    }

    await query(
      `UPDATE fields 
       SET name = ?, type = ?, price = ?, open_hour = ?, close_hour = ?, status = ?, info = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        name ?? existing[0].name,
        type ?? existing[0].type,
        price !== undefined ? parseFloat(price) : existing[0].price,
        open_hour !== undefined ? parseInt(open_hour, 10) : existing[0].open_hour,
        close_hour !== undefined ? parseInt(close_hour, 10) : existing[0].close_hour,
        status ?? existing[0].status,
        info ?? existing[0].info,
        id,
      ]
    );

    const actor = req.user ? `${req.user.name} (${req.user.role})` : 'Admin';
    await createAuditLog({
      actor,
      action: 'FIELD_MGMT',
      activity: `Ubah data lapangan ${id} (${name || existing[0].name})`,
      userId: req.user?.id,
    });

    return res.json({ ok: true, message: 'Data lapangan berhasil diperbarui.' });
  } catch (error) {
    console.error('[updateField Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal memperbarui data lapangan.' });
  }
};

// b. Admin mengelola data lapangan: Hapus lapangan
export const deleteField = async (req, res) => {
  try {
    const { id } = req.params;

    // Cek apakah ada booking aktif
    const activeBookings = await query(
      "SELECT id FROM bookings WHERE field_id = ? AND status IN ('menunggu_pembayaran', 'dikonfirmasi') LIMIT 1",
      [id]
    );
    if (activeBookings.length > 0) {
      return res.status(400).json({
        ok: false,
        message: 'Lapangan tidak dapat dihapus karena masih memiliki pemesanan aktif.',
      });
    }

    await query('DELETE FROM fields WHERE id = ?', [id]);

    const actor = req.user ? `${req.user.name} (${req.user.role})` : 'Admin';
    await createAuditLog({
      actor,
      action: 'FIELD_MGMT',
      activity: `Hapus lapangan ${id}`,
      userId: req.user?.id,
    });

    return res.json({ ok: true, message: 'Lapangan berhasil dihapus.' });
  } catch (error) {
    console.error('[deleteField Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal menghapus lapangan.' });
  }
};
