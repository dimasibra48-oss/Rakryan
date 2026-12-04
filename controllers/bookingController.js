import PDFDocument from 'pdfkit';
import { query } from '../config/database.js';
import { createAuditLog } from '../middleware/auditMiddleware.js';

/**
 * c. Penyewa melihat jadwal harian: Ambil daftar slot jam yang sudah terisi
 */
export const getSchedule = async (req, res) => {
  try {
    const { fieldId, date } = req.query;

    if (!fieldId || !date) {
      return res.status(400).json({ ok: false, message: 'Parameter fieldId dan date wajib disertakan.' });
    }

    const bookings = await query(
      `SELECT id, customer_name, start_hour, end_hour, hours_json, status 
       FROM bookings 
       WHERE field_id = ? AND booking_date = ? AND status != 'dibatalkan'`,
      [fieldId, date]
    );

    const takenHours = [];
    const takenDetails = {};

    bookings.forEach((b) => {
      let hours = [];
      if (b.hours_json) {
        try { hours = JSON.parse(b.hours_json); } catch (e) { hours = []; }
      }
      if (hours.length === 0) {
        for (let h = b.start_hour; h < b.end_hour; h++) {
          hours.push(h);
        }
      }

      hours.forEach((h) => {
        takenHours.push(h);
        takenDetails[h] = {
          bookingId: b.id,
          status: b.status,
          customerName: b.customer_name,
        };
      });
    });

    return res.json({
      ok: true,
      fieldId,
      date,
      takenHours: [...new Set(takenHours)].sort((a, b) => a - b),
      takenDetails,
      bookings,
    });
  } catch (error) {
    console.error('[getSchedule Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil jadwal lapangan.' });
  }
};

/**
 * NILAI TAMBAHAN 1: Halaman Jadwal Mingguan (7 Hari) untuk Satu Lapangan
 * Menyediakan matriks slot jam per hari selama 7 hari berturut-turut.
 * Endpoint: GET /api/bookings/weekly-schedule?fieldId=...&startDate=...
 */
export const getWeeklySchedule = async (req, res) => {
  try {
    const { fieldId, startDate } = req.query;

    if (!fieldId) {
      return res.status(400).json({ ok: false, message: 'Parameter fieldId wajib disertakan.' });
    }

    // Ambil data lapangan
    const fields = await query('SELECT * FROM fields WHERE id = ?', [fieldId]);
    if (fields.length === 0) {
      return res.status(404).json({ ok: false, message: 'Lapangan tidak ditemukan.' });
    }
    const field = fields[0];

    // Tentukan tanggal awal (default: hari ini)
    const baseDate = startDate ? new Date(startDate) : new Date();
    if (isNaN(baseDate.getTime())) {
      return res.status(400).json({ ok: false, message: 'Format startDate tidak valid (gunakan YYYY-MM-DD).' });
    }

    const dayNamesId = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const monthNamesId = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    // Hitung rentang 7 hari
    const daysList = [];
    const dateStrings = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + i);

      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const dateNum = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${dateNum}`;

      dateStrings.push(dateStr);
      daysList.push({
        date: dateStr,
        dayName: dayNamesId[d.getDay()],
        formatted: `${d.getDate()} ${monthNamesId[d.getMonth()]} ${year}`,
        dayOfWeek: d.getDay(),
      });
    }

    const startPeriod = dateStrings[0];
    const endPeriod = dateStrings[6];

    // Ambil semua booking untuk lapangan tersebut pada rentang 7 hari
    const bookings = await query(
      `SELECT id, customer_name, booking_date, start_hour, end_hour, hours_json, status, total_price
       FROM bookings
       WHERE field_id = ? 
         AND booking_date BETWEEN ? AND ? 
         AND status != 'dibatalkan'
       ORDER BY booking_date ASC, start_hour ASC`,
      [fieldId, startPeriod, endPeriod]
    );

    // Petakan booking berdasarkan tanggal dan jam
    const bookingMap = {};
    bookings.forEach((b) => {
      // Normalisasi format tanggal YYYY-MM-DD
      const bDate = typeof b.booking_date === 'string'
        ? b.booking_date.split('T')[0]
        : new Date(b.booking_date).toISOString().split('T')[0];

      if (!bookingMap[bDate]) bookingMap[bDate] = {};

      let hours = [];
      if (b.hours_json) {
        try { hours = JSON.parse(b.hours_json); } catch (e) { hours = []; }
      }
      if (hours.length === 0) {
        for (let h = b.start_hour; h < b.end_hour; h++) hours.push(h);
      }

      hours.forEach((h) => {
        bookingMap[bDate][h] = {
          bookingId: b.id,
          status: b.status,
          customerName: b.customer_name,
        };
      });
    });

    // Susun matriks 7 hari x slot jam operasional
    const openHour = field.open_hour || 8;
    const closeHour = field.close_hour || 22;

    const scheduleMatrix = daysList.map((day) => {
      const daySlots = [];
      const dayBookings = bookingMap[day.date] || {};

      for (let h = openHour; h < closeHour; h++) {
        const bookedInfo = dayBookings[h];
        daySlots.push({
          hour: h,
          timeLabel: `${String(h).padStart(2, '0')}:00 - ${String(h + 1).padStart(2, '0')}:00`,
          isBooked: Boolean(bookedInfo),
          bookingId: bookedInfo ? bookedInfo.bookingId : null,
          status: bookedInfo ? bookedInfo.status : 'available',
          customerName: bookedInfo ? bookedInfo.customerName : null,
        });
      }

      return {
        ...day,
        slots: daySlots,
      };
    });

    return res.json({
      ok: true,
      field: {
        id: field.id,
        name: field.name,
        type: field.type,
        price: field.price,
        openHour,
        closeHour,
        status: field.status,
      },
      period: {
        startDate: startPeriod,
        endDate: endPeriod,
      },
      schedule: scheduleMatrix,
    });
  } catch (error) {
    console.error('[getWeeklySchedule Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil jadwal mingguan.' });
  }
};

/**
 * c & e. Buat booking baru:
 * Digunakan oleh Penyewa mandiri atau Petugas (walk-in atas nama penyewa)
 */
export const createBooking = async (req, res) => {
  try {
    const {
      field_id,
      booking_date,
      start_hour,
      end_hour,
      hours,
      customer_name,
      phone,
      userId = null,
    } = req.body;

    let sHour = parseInt(start_hour, 10);
    let eHour = parseInt(end_hour, 10);
    let hoursArr = [];

    if (Array.isArray(hours) && hours.length > 0) {
      hoursArr = [...hours].map((h) => parseInt(h, 10)).sort((a, b) => a - b);
      sHour = hoursArr[0];
      eHour = hoursArr[hoursArr.length - 1] + 1;
    } else if (!isNaN(sHour) && !isNaN(eHour) && eHour > sHour) {
      for (let h = sHour; h < eHour; h++) {
        hoursArr.push(h);
      }
    } else {
      return res.status(400).json({ ok: false, message: 'Jam mulai dan jam selesai tidak valid.' });
    }

    if (!field_id || !booking_date) {
      return res.status(400).json({ ok: false, message: 'Lapangan dan tanggal booking wajib diisi.' });
    }

    let cName = customer_name;
    let cPhone = phone;
    let bUserId = userId;

    if (req.user && req.user.role === 'penyewa') {
      bUserId = req.user.id;
      cName = cName || req.user.name;
      cPhone = cPhone || req.user.phone || '';
    }

    if (!cName || !cPhone) {
      return res.status(400).json({ ok: false, message: 'Nama pemesan dan nomor telepon wajib diisi.' });
    }

    const fields = await query('SELECT * FROM fields WHERE id = ?', [field_id]);
    if (fields.length === 0) {
      return res.status(404).json({ ok: false, message: 'Data lapangan tidak ditemukan.' });
    }
    const field = fields[0];

    if (field.status !== 'Aktif') {
      return res.status(400).json({ ok: false, message: `Lapangan sedang ${field.status} dan tidak dapat dipesan.` });
    }

    if (sHour < field.open_hour || eHour > field.close_hour) {
      return res.status(400).json({
        ok: false,
        message: `Jam operasional lapangan adalah ${field.open_hour}:00 - ${field.close_hour}:00.`,
      });
    }

    // Validasi bentrok jadwal
    const existingBookings = await query(
      `SELECT id, start_hour, end_hour, hours_json 
       FROM bookings 
       WHERE field_id = ? AND booking_date = ? AND status != 'dibatalkan'`,
      [field_id, booking_date]
    );

    const takenSet = new Set();
    existingBookings.forEach((eb) => {
      let ebHours = [];
      if (eb.hours_json) {
        try { ebHours = JSON.parse(eb.hours_json); } catch (e) {}
      }
      if (ebHours.length === 0) {
        for (let h = eb.start_hour; h < eb.end_hour; h++) ebHours.push(h);
      }
      ebHours.forEach((h) => takenSet.add(h));
    });

    const isConflict = hoursArr.some((h) => takenSet.has(h));
    if (isConflict) {
      return res.status(409).json({
        ok: false,
        message: 'Slot jadwal pada jam tersebut sudah terisi. Silakan pilih jam atau tanggal lain.',
      });
    }

    const duration = hoursArr.length;
    const totalPrice = duration * parseFloat(field.price);

    const countRows = await query('SELECT COUNT(*) as total FROM bookings');
    const nextNum = (countRows[0]?.total || 0) + 1;
    const bookingId = `BK-${String(nextNum).padStart(4, '0')}`;

    const status = 'menunggu_pembayaran';
    const hoursJsonStr = JSON.stringify(hoursArr);

    await query(
      `INSERT INTO bookings 
       (id, user_id, customer_name, phone, field_id, booking_date, start_hour, end_hour, duration, hours_json, total_price, status, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        bookingId,
        bUserId,
        cName,
        cPhone,
        field_id,
        booking_date,
        sHour,
        eHour,
        duration,
        hoursJsonStr,
        totalPrice,
        status,
        req.user?.id || null,
      ]
    );

    const actorRole = req.user ? req.user.role.charAt(0).toUpperCase() + req.user.role.slice(1) : 'Sistem';
    const actorName = req.user ? `${req.user.name} (${actorRole})` : cName;
    await createAuditLog({
      actor: actorName,
      action: 'BOOKING',
      activity: `Buat booking baru #${bookingId} di ${field.name} (${booking_date} jam ${sHour}:00-${eHour}:00)`,
      userId: req.user?.id || null,
    });

    return res.status(201).json({
      ok: true,
      message: 'Booking berhasil dibuat. Silakan lakukan pembayaran.',
      data: {
        id: bookingId,
        userId: bUserId,
        customerName: cName,
        phone: cPhone,
        fieldId: field_id,
        fieldName: field.name,
        date: booking_date,
        startHour: sHour,
        endHour: eHour,
        duration,
        hours: hoursArr,
        totalPrice,
        status,
      },
    });
  } catch (error) {
    console.error('[createBooking Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal membuat booking.' });
  }
};

/**
 * d + Nilai Tambahan:
 * Riwayat booking milik penyewa login dengan Server-Side Search, Sort, dan Pagination/Infinite Scroll
 */
export const getMyBookings = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.max(1, parseInt(req.query.limit || '10', 10));
    const offset = (page - 1) * limit;

    const { status, search, sortBy = 'created_at', sortOrder = 'DESC' } = req.query;

    let whereClauses = ['b.user_id = ?'];
    let params = [req.user.id];

    if (status) {
      whereClauses.push('b.status = ?');
      params.push(status);
    }
    if (search && search.trim()) {
      whereClauses.push('(b.id LIKE ? OR f.name LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    // Total Count
    const countRes = await query(
      `SELECT COUNT(*) as total FROM bookings b JOIN fields f ON b.field_id = f.id ${whereSql}`,
      params
    );
    const total = countRes[0]?.total || 0;
    const totalPages = Math.ceil(total / limit);

    // Server-Side Sort
    const validSortFields = {
      created_at: 'b.created_at',
      booking_date: 'b.booking_date',
      total_price: 'b.total_price',
      status: 'b.status',
      id: 'b.id',
    };
    const sortField = validSortFields[sortBy] || 'b.created_at';
    const sortDirection = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const bookings = await query(
      `SELECT b.*, f.name as field_name, f.type as field_type, f.price as field_price
       FROM bookings b
       JOIN fields f ON b.field_id = f.id
       ${whereSql}
       ORDER BY ${sortField} ${sortDirection}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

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
        sortBy,
        sortOrder: sortDirection,
      },
      data: bookings,
    });
  } catch (error) {
    console.error('[getMyBookings Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil riwayat booking.' });
  }
};

/**
 * e & i + Nilai Tambahan:
 * Petugas & Admin melihat seluruh booking dengan Server-Side Search, Sort, dan Pagination/Infinite Scroll
 */
export const getAllBookings = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.max(1, parseInt(req.query.limit || '10', 10));
    const offset = (page - 1) * limit;

    const {
      status,
      date,
      fieldId,
      search,
      sortBy = 'created_at',
      sortOrder = 'DESC',
      startDate,
      endDate,
    } = req.query;

    let whereClauses = [];
    let params = [];

    // Filter status
    if (status) {
      whereClauses.push('b.status = ?');
      params.push(status);
    }
    // Filter tanggal tunggal
    if (date) {
      whereClauses.push('b.booking_date = ?');
      params.push(date);
    }
    // Filter rentang tanggal
    if (startDate && endDate) {
      whereClauses.push('b.booking_date BETWEEN ? AND ?');
      params.push(startDate, endDate);
    }
    // Filter lapangan
    if (fieldId) {
      whereClauses.push('b.field_id = ?');
      params.push(fieldId);
    }
    // Server-Side Search: kode booking, nama pemesan, no telepon, atau nama lapangan
    if (search && search.trim()) {
      whereClauses.push('(b.id LIKE ? OR b.customer_name LIKE ? OR b.phone LIKE ? OR f.name LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Hitung total untuk pagination / infinite scroll
    const countSql = `
      SELECT COUNT(*) as total 
      FROM bookings b 
      LEFT JOIN fields f ON b.field_id = f.id 
      ${whereSql}
    `;
    const countRes = await query(countSql, params);
    const total = countRes[0]?.total || 0;
    const totalPages = Math.ceil(total / limit);

    // Server-Side Sort dengan whitelist proteksi SQL Injection
    const validSortFields = {
      created_at: 'b.created_at',
      booking_date: 'b.booking_date',
      total_price: 'b.total_price',
      status: 'b.status',
      customer_name: 'b.customer_name',
      id: 'b.id',
      duration: 'b.duration',
    };
    const sortField = validSortFields[sortBy] || 'b.created_at';
    const sortDirection = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    // Ambil data dengan LIMIT dan OFFSET
    const sql = `
      SELECT b.*, f.name as field_name, f.type as field_type, f.price as field_price
      FROM bookings b
      LEFT JOIN fields f ON b.field_id = f.id
      ${whereSql}
      ORDER BY ${sortField} ${sortDirection}
      LIMIT ? OFFSET ?
    `;

    const bookings = await query(sql, [...params, limit, offset]);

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
        sortBy,
        sortOrder: sortDirection,
      },
      data: bookings,
    });
  } catch (error) {
    console.error('[getAllBookings Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengambil daftar booking.' });
  }
};

/**
 * d & e. Pembatalan booking
 */
export const cancelBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};

    const rows = await query('SELECT * FROM bookings WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, message: 'Data booking tidak ditemukan.' });
    }

    const booking = rows[0];

    if (req.user.role === 'penyewa') {
      if (booking.user_id !== req.user.id) {
        return res.status(403).json({ ok: false, message: 'Anda tidak memiliki hak untuk membatalkan booking ini.' });
      }
      if (booking.status !== 'menunggu_pembayaran') {
        return res.status(400).json({
          ok: false,
          message: 'Booking yang sudah dikonfirmasi atau selesai tidak dapat dibatalkan oleh penyewa.',
        });
      }
    }

    if (booking.status === 'dibatalkan') {
      return res.status(400).json({ ok: false, message: 'Booking ini sudah dibatalkan sebelumnya.' });
    }

    await query("UPDATE bookings SET status = 'dibatalkan', updated_at = NOW() WHERE id = ?", [id]);

    const actorRole = req.user.role.charAt(0).toUpperCase() + req.user.role.slice(1);
    await createAuditLog({
      actor: `${req.user.name} (${actorRole})`,
      action: 'BATAL',
      activity: `Batalkan booking #${id}${reason ? ` (Alasan: ${reason})` : ''}`,
      userId: req.user.id,
    });

    return res.json({
      ok: true,
      message: `Booking #${id} berhasil dibatalkan.`,
    });
  } catch (error) {
    console.error('[cancelBooking Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal membatalkan booking.' });
  }
};

/**
 * e. Petugas & Admin: Mengonfirmasi pembayaran
 */
export const confirmPayment = async (req, res) => {
  try {
    const { id } = req.params;

    const rows = await query('SELECT * FROM bookings WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, message: 'Data booking tidak ditemukan.' });
    }

    const booking = rows[0];
    if (booking.status === 'dibatalkan') {
      return res.status(400).json({ ok: false, message: 'Booking yang sudah dibatalkan tidak dapat dikonfirmasi.' });
    }

    await query("UPDATE bookings SET status = 'dikonfirmasi', updated_at = NOW() WHERE id = ?", [id]);

    const actorRole = req.user.role.charAt(0).toUpperCase() + req.user.role.slice(1);
    await createAuditLog({
      actor: `${req.user.name} (${actorRole})`,
      action: 'BAYAR',
      activity: `Konfirmasi pembayaran booking #${id} sebesar Rp ${Number(booking.total_price).toLocaleString('id-ID')}`,
      userId: req.user.id,
    });

    return res.json({
      ok: true,
      message: `Pembayaran booking #${id} berhasil dikonfirmasi.`,
    });
  } catch (error) {
    console.error('[confirmPayment Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengonfirmasi pembayaran.' });
  }
};

/**
 * e. Petugas & Admin: Menandai booking selesai
 */
export const markCompleted = async (req, res) => {
  try {
    const { id } = req.params;

    const rows = await query('SELECT * FROM bookings WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, message: 'Data booking tidak ditemukan.' });
    }

    const booking = rows[0];
    if (booking.status !== 'dikonfirmasi') {
      return res.status(400).json({
        ok: false,
        message: 'Hanya booking dengan status "dikonfirmasi" yang dapat ditandai selesai.',
      });
    }

    await query("UPDATE bookings SET status = 'selesai', updated_at = NOW() WHERE id = ?", [id]);

    const actorRole = req.user.role.charAt(0).toUpperCase() + req.user.role.slice(1);
    await createAuditLog({
      actor: `${req.user.name} (${actorRole})`,
      action: 'SELESAI',
      activity: `Tandai booking #${id} telah selesai`,
      userId: req.user.id,
    });

    return res.json({
      ok: true,
      message: `Booking #${id} telah ditandai selesai.`,
    });
  } catch (error) {
    console.error('[markCompleted Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal menandai booking selesai.' });
  }
};

/**
 * f. Bukti Booking (Detail JSON)
 */
export const getBookingDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const rows = await query(
      `SELECT b.*, f.name as field_name, f.type as field_type, f.price as field_price, f.info as field_info
       FROM bookings b
       LEFT JOIN fields f ON b.field_id = f.id
       WHERE b.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ ok: false, message: 'Booking tidak ditemukan.' });
    }

    return res.json({ ok: true, data: rows[0] });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error.message });
  }
};

/**
 * NILAI TAMBAHAN 2: Bukti Booking Dapat Diunduh sebagai File PDF
 * Menghasilkan file PDF resmi menggunakan PDFKit yang langsung di-download di browser.
 * Endpoint: GET /api/bookings/:id/pdf
 */
export const downloadBookingPdf = async (req, res) => {
  try {
    const { id } = req.params;

    const rows = await query(
      `SELECT b.*, f.name as field_name, f.type as field_type, f.price as field_price
       FROM bookings b
       LEFT JOIN fields f ON b.field_id = f.id
       WHERE b.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ ok: false, message: 'Bukti booking tidak ditemukan.' });
    }

    const b = rows[0];
    const hoursLabel = `${String(b.start_hour).padStart(2, '0')}:00 - ${String(b.end_hour).padStart(2, '0')}:00 WIB (${b.duration} Jam)`;
    const formattedPrice = `Rp ${Number(b.total_price).toLocaleString('id-ID')}`;
    const statusText = b.status.toUpperCase().replace('_', ' ');

    // Buat Dokumen PDF
    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
    });

    const filename = `Bukti_Booking_${b.id}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    doc.pipe(res);

    // Header Card / Banner
    doc.rect(40, 40, 515, 75).fill('#0284c7');
    doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text('ARENALAPANG', 55, 55);
    doc.fontSize(11).font('Helvetica').text('Sistem Pemesanan Lapangan Olahraga Terpadu', 55, 82);
    doc.fontSize(13).font('Helvetica-Bold').text('BUKTI RESMI BOOKING', 380, 68, { align: 'right', width: 160 });

    // Status Badge Box
    const badgeColors = {
      menunggu_pembayaran: '#eab308',
      dikonfirmasi: '#10b981',
      selesai: '#3b82f6',
      dibatalkan: '#ef4444',
    };
    const badgeColor = badgeColors[b.status] || '#64748b';

    doc.rect(40, 135, 515, 36).fill('#f8fafc');
    doc.rect(40, 135, 515, 36).stroke('#cbd5e1');
    doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text(`KODE PEMESANAN: #${b.id}`, 55, 147);

    doc.roundedRect(420, 142, 120, 22, 4).fill(badgeColor);
    doc.fillColor('#FFFFFF').fontSize(10).font('Helvetica-Bold').text(statusText, 420, 148, { align: 'center', width: 120 });

    // Section Informasi Pemesanan
    let currentY = 190;
    doc.fillColor('#0284c7').fontSize(13).font('Helvetica-Bold').text('DETAIL PEMESANAN', 40, currentY);
    doc.moveTo(40, currentY + 18).lineTo(555, currentY + 18).strokeColor('#e2e8f0').lineWidth(1).stroke();

    currentY += 28;

    const drawRow = (label, value, y) => {
      doc.fillColor('#64748b').fontSize(10).font('Helvetica').text(label, 50, y, { width: 160 });
      doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text(`:  ${value}`, 210, y, { width: 340 });
    };

    const formattedDate = new Date(b.booking_date).toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    drawRow('Nama Pemesan', b.customer_name, currentY);
    drawRow('Nomor Telepon / WhatsApp', b.phone, currentY + 22);
    drawRow('Nama Lapangan', `${b.field_name} (${b.field_type})`, currentY + 44);
    drawRow('Tanggal Main', formattedDate, currentY + 66);
    drawRow('Waktu / Jam Main', hoursLabel, currentY + 88);
    drawRow('Durasi Sewa', `${b.duration} Jam`, currentY + 110);
    drawRow('Tarif per Jam', `Rp ${Number(b.field_price).toLocaleString('id-ID')} / jam`, currentY + 132);

    currentY += 165;

    // Kotak Total Biaya
    doc.rect(40, currentY, 515, 50).fill('#f1f5f9');
    doc.rect(40, currentY, 515, 50).stroke('#0284c7');
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text('TOTAL PEMBAYARAN', 60, currentY + 18);
    doc.fillColor('#0284c7').fontSize(16).font('Helvetica-Bold').text(formattedPrice, 320, currentY + 17, { align: 'right', width: 220 });

    currentY += 75;

    // Catatan Penting
    doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Catatan & Petunjuk Penggunaan:', 40, currentY);
    currentY += 18;
    doc.fillColor('#475569').fontSize(9).font('Helvetica').text('1. Tunjukkan bukti booking PDF ini (cetak atau dari ponsel) kepada petugas lapangan saat check-in.', 45, currentY);
    doc.text('2. Harap hadir 10-15 menit sebelum jam mulai yang tertera di bukti pemesanan.', 45, currentY + 14);
    doc.text('3. Pastikan status pembayaran telah Dikonfirmasi sebelum memasuki lapangan.', 45, currentY + 28);
    doc.text('4. Pembatalan booking oleh penyewa hanya berlaku selama status masih Menunggu Pembayaran.', 45, currentY + 42);

    // Footer
    currentY += 80;
    doc.moveTo(40, currentY).lineTo(555, currentY).strokeColor('#cbd5e1').stroke();
    doc.fillColor('#94a3b8').fontSize(8).font('Helvetica').text(
      `Dicetak secara otomatis oleh Sistem ArenaLapang pada ${new Date().toLocaleString('id-ID')}`,
      40,
      currentY + 10,
      { align: 'center', width: 515 }
    );

    doc.end();
  } catch (error) {
    console.error('[downloadBookingPdf Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengunduh bukti booking PDF.' });
  }
};

/**
 * f. Bukti Booking (Halaman HTML siap cetak lewat browser - window.print())
 */
export const renderPrintReceipt = async (req, res) => {
  try {
    const { id } = req.params;

    const rows = await query(
      `SELECT b.*, f.name as field_name, f.type as field_type, f.price as field_price
       FROM bookings b
       LEFT JOIN fields f ON b.field_id = f.id
       WHERE b.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).send('<h2>Bukti booking tidak ditemukan.</h2>');
    }

    const b = rows[0];
    const hoursLabel = `${String(b.start_hour).padStart(2, '0')}:00 - ${String(b.end_hour).padStart(2, '0')}:00 WIB (${b.duration} Jam)`;
    const formattedPrice = `Rp ${Number(b.total_price).toLocaleString('id-ID')}`;

    const statusBadgeColors = {
      menunggu_pembayaran: '#eab308',
      dikonfirmasi: '#10b981',
      selesai: '#3b82f6',
      dibatalkan: '#ef4444',
    };
    const badgeColor = statusBadgeColors[b.status] || '#6b7280';
    const statusText = b.status.toUpperCase().replace('_', ' ');

    const html = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Bukti Booking #${b.id} - ArenaLapang</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; margin: 0; padding: 30px; color: #1e293b; }
        .receipt-card { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
        .logo { font-size: 24px; font-weight: 800; color: #0284c7; }
        .receipt-title { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 600; margin-top: 4px; }
        .badge { display: inline-block; padding: 6px 14px; border-radius: 9999px; font-size: 12px; font-weight: 700; color: #fff; background: ${badgeColor}; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
        .info-item { display: flex; flex-direction: column; }
        .info-label { font-size: 12px; color: #64748b; font-weight: 500; }
        .info-value { font-size: 15px; font-weight: 600; color: #0f172a; margin-top: 2px; }
        .table-section { border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 16px 0; margin-bottom: 24px; }
        .total-row { display: flex; justify-content: space-between; align-items: center; font-size: 18px; font-weight: 800; color: #0f172a; }
        .footer { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 24px; }
        .btn-group { display: flex; gap: 12px; justify-content: center; margin-top: 24px; }
        .btn-print { padding: 10px 20px; background: #0284c7; color: #fff; font-weight: 600; border: none; border-radius: 8px; cursor: pointer; text-decoration: none; }
        .btn-pdf { padding: 10px 20px; background: #10b981; color: #fff; font-weight: 600; border: none; border-radius: 8px; cursor: pointer; text-decoration: none; }
        .btn-print:hover { background: #0369a1; }
        .btn-pdf:hover { background: #059669; }
        @media print {
          body { background: #fff; padding: 0; }
          .receipt-card { box-shadow: none; border: none; padding: 0; }
          .btn-group { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="receipt-card">
        <div class="header">
          <div>
            <div class="logo">⚽ ArenaLapang</div>
            <div class="receipt-title">Bukti Resmi Pemesanan</div>
          </div>
          <div>
            <span class="badge">${statusText}</span>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">Kode Booking</span>
            <span class="info-value">#${b.id}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Tanggal Dibuat</span>
            <span class="info-value">${new Date(b.created_at).toLocaleDateString('id-ID')}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Nama Pemesan</span>
            <span class="info-value">${b.customer_name}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Nomor Telepon</span>
            <span class="info-value">${b.phone}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Lapangan</span>
            <span class="info-value">${b.field_name} (${b.field_type})</span>
          </div>
          <div class="info-item">
            <span class="info-label">Jadwal Main</span>
            <span class="info-value">${new Date(b.booking_date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
          </div>
          <div class="info-item" style="grid-column: span 2;">
            <span class="info-label">Waktu / Jam Main</span>
            <span class="info-value">${hoursLabel}</span>
          </div>
        </div>

        <div class="table-section">
          <div class="total-row">
            <span>Total Biaya</span>
            <span style="color: #0284c7;">${formattedPrice}</span>
          </div>
        </div>

        <div class="footer">
          <p>Tunjukkan bukti ini kepada petugas lapangan saat check-in.<br/>Terima kasih telah berolahraga bersama ArenaLapang!</p>
          <div class="btn-group">
            <button class="btn-print" onclick="window.print()">🖨️ Cetak Browser</button>
            <a class="btn-pdf" href="/api/bookings/${b.id}/pdf">📥 Unduh File PDF</a>
          </div>
        </div>
      </div>
    </body>
    </html>
    `;

    return res.send(html);
  } catch (error) {
    console.error('[renderPrintReceipt Error]', error);
    return res.status(500).send('Gagal menampilkan bukti booking.');
  }
};
