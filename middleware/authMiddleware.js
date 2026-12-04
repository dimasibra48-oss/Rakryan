import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'arenalapang_super_secret_jwt_key_2026';

// Middleware verifikasi token JWT
export const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  // Support Bearer token di header atau query param ?token=... (berguna untuk link print)
  let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  if (!token && req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({
      ok: false,
      message: 'Akses ditolak. Token autentikasi tidak ditemukan. Silakan login terlebih dahulu.',
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, username, name, email, role }
    next();
  } catch (error) {
    return res.status(403).json({
      ok: false,
      message: 'Token tidak valid atau telah kedaluwarsa. Silakan login kembali.',
    });
  }
};

// Middleware verifikasi Role pengguna (RBAC)
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, message: 'Tidak terautentikasi.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        ok: false,
        message: `Akses ditolak. Fitur ini hanya untuk pengguna dengan hak akses: ${allowedRoles.join(', ')}.`,
      });
    }

    next();
  };
};
