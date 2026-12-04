import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/database.js';
import { createAuditLog } from '../middleware/auditMiddleware.js';

const JWT_SECRET = process.env.JWT_SECRET || 'arenalapang_super_secret_jwt_key_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';

// a. Daftar (Register) akun penyewa baru
export const register = async (req, res) => {
  try {
    const { username, name, email, phone, password } = req.body;

    if (!username || !password || !name) {
      return res.status(400).json({ ok: false, message: 'Username, nama, dan kata sandi wajib diisi.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ ok: false, message: 'Kata sandi minimal 8 karakter.' });
    }

    // Cek duplikasi username atau email
    const existing = await query(
      'SELECT id, username, email FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?)',
      [username, email || '']
    );

    if (existing.length > 0) {
      if (existing[0].username === username) {
        return res.status(400).json({ ok: false, message: 'Username sudah digunakan.' });
      }
      return res.status(400).json({ ok: false, message: 'Email sudah terdaftar.' });
    }

    // Hash password dengan bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Generate Custom ID seperti USR-PNY-00843
    const countRows = await query("SELECT COUNT(*) as total FROM users WHERE role = 'penyewa'");
    const nextNum = (countRows[0]?.total || 0) + 1;
    const userId = `USR-PNY-${String(nextNum).padStart(5, '0')}`;

    await query(
      `INSERT INTO users (id, username, name, email, phone, password, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'penyewa', 1, NOW())`,
      [userId, username, name, email || null, phone || null, hashedPassword]
    );

    await createAuditLog({
      actor: `${name} (Penyewa)`,
      action: 'REGISTER',
      activity: `Penyewa baru mendaftar: ${username} (${userId})`,
      userId,
    });

    return res.status(201).json({
      ok: true,
      message: 'Pendaftaran berhasil. Silakan login ke akun Anda.',
      data: { id: userId, username, name, email, role: 'penyewa' },
    });
  } catch (error) {
    console.error('[Register Error]', error);
    return res.status(500).json({ ok: false, message: 'Terjadi kesalahan pada server saat pendaftaran.' });
  }
};

// a. Login dengan username/email dan password (mendukung role validation)
export const login = async (req, res) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ ok: false, message: 'Username dan kata sandi wajib diisi.' });
    }

    // Cari berdasarkan username atau email
    const users = await query(
      'SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1',
      [username.trim(), username.trim()]
    );

    if (users.length === 0) {
      return res.status(401).json({ ok: false, message: 'Username/Email atau kata sandi salah.' });
    }

    const user = users[0];

    // Verifikasi hash password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ ok: false, message: 'Username/Email atau kata sandi salah.' });
    }

    // Cek status aktif
    if (!user.active) {
      return res.status(403).json({ ok: false, message: 'Akun Anda nonaktif. Silakan hubungi admin.' });
    }

    // Validasi role jika dikirim dari frontend (penyewa, petugas, admin)
    if (role && user.role !== role) {
      return res.status(403).json({ ok: false, message: `Akun ini bukan terdaftar sebagai peran ${role}.` });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // h. Audit log mencatat login
    const roleCapital = user.role.charAt(0).toUpperCase() + user.role.slice(1);
    await createAuditLog({
      actor: `${user.name} (${roleCapital})`,
      action: 'LOGIN',
      activity: `User login ke sistem: ${user.username}`,
      userId: user.id,
    });

    return res.json({
      ok: true,
      message: 'Login berhasil.',
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        active: Boolean(user.active),
      },
    });
  } catch (error) {
    console.error('[Login Error]', error);
    return res.status(500).json({ ok: false, message: 'Terjadi kesalahan pada server saat login.' });
  }
};

// a. Logout
export const logout = async (req, res) => {
  try {
    if (req.user) {
      const roleCapital = req.user.role.charAt(0).toUpperCase() + req.user.role.slice(1);
      await createAuditLog({
        actor: `${req.user.name} (${roleCapital})`,
        action: 'LOGOUT',
        activity: `User keluar dari sistem: ${req.user.username}`,
        userId: req.user.id,
      });
    }

    return res.json({
      ok: true,
      message: 'Logout berhasil. Sesi telah diakhiri.',
    });
  } catch (error) {
    console.error('[Logout Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal melakukan logout.' });
  }
};

// Profil pengguna saat ini
export const getProfile = async (req, res) => {
  try {
    const users = await query('SELECT id, username, name, email, phone, role, active, created_at FROM users WHERE id = ?', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({ ok: false, message: 'User tidak ditemukan.' });
    }
    return res.json({ ok: true, data: users[0] });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error.message });
  }
};

// Ubah profil
export const updateProfile = async (req, res) => {
  try {
    const { name, phone } = req.body;
    await query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.user.id]);
    return res.json({ ok: true, message: 'Profil berhasil diperbarui.' });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error.message });
  }
};

// Ubah kata sandi
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ ok: false, message: 'Kata sandi saat ini dan kata sandi baru harus diisi.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ ok: false, message: 'Kata sandi baru minimal 8 karakter.' });
    }

    const rows = await query('SELECT password FROM users WHERE id = ?', [req.user.id]);
    const isMatch = await bcrypt.compare(currentPassword, rows[0].password);
    if (!isMatch) {
      return res.status(400).json({ ok: false, message: 'Kata sandi saat ini salah.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);
    await query('UPDATE users SET password = ? WHERE id = ?', [hashed, req.user.id]);

    return res.json({ ok: true, message: 'Kata sandi berhasil diubah.' });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error.message });
  }
};
