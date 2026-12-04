import ExcelJS from 'exceljs';
import { query } from '../config/database.js';
import { createAuditLog } from '../middleware/auditMiddleware.js';

/**
 * g. Admin melihat rekap pendapatan per lapangan pada rentang tanggal yang dipilih
 */
export const getRevenueReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        ok: false,
        message: 'Parameter startDate dan endDate wajib diisi (format: YYYY-MM-DD).',
      });
    }

    // Ambil data agregat per lapangan untuk status 'dikonfirmasi' atau 'selesai'
    const sql = `
      SELECT 
        f.id AS field_id,
        f.name AS field_name,
        f.type AS field_type,
        f.price AS field_price,
        COUNT(b.id) AS total_bookings,
        COALESCE(SUM(b.duration), 0) AS total_hours,
        COALESCE(SUM(b.total_price), 0) AS total_revenue
      FROM fields f
      LEFT JOIN bookings b ON f.id = b.field_id 
        AND b.booking_date BETWEEN ? AND ? 
        AND b.status IN ('dikonfirmasi', 'selesai')
      GROUP BY f.id, f.name, f.type, f.price
      ORDER BY total_revenue DESC
    `;

    const rows = await query(sql, [startDate, endDate]);

    // Ringkasan Total Keseluruhan
    const totalRevenueAll = rows.reduce((acc, curr) => acc + parseFloat(curr.total_revenue || 0), 0);
    const totalBookingsAll = rows.reduce((acc, curr) => acc + parseInt(curr.total_bookings || 0, 10), 0);
    const totalHoursAll = rows.reduce((acc, curr) => acc + parseInt(curr.total_hours || 0, 10), 0);

    return res.json({
      ok: true,
      period: { startDate, endDate },
      summary: {
        totalRevenue: totalRevenueAll,
        totalBookings: totalBookingsAll,
        totalHours: totalHoursAll,
      },
      data: rows.map((r) => ({
        ...r,
        total_bookings: parseInt(r.total_bookings, 10),
        total_hours: parseInt(r.total_hours, 10),
        total_revenue: parseFloat(r.total_revenue),
      })),
    });
  } catch (error) {
    console.error('[getRevenueReport Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal menghasilkan rekap pendapatan.' });
  }
};

/**
 * g & h. Ekspor rekap pendapatan ke file Excel (.xlsx)
 * Menggunakan ExcelJS dan mencatat audit log
 */
export const exportRevenueExcel = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ ok: false, message: 'Parameter startDate dan endDate wajib diisi.' });
    }

    const sql = `
      SELECT 
        f.id AS field_id,
        f.name AS field_name,
        f.type AS field_type,
        f.price AS field_price,
        COUNT(b.id) AS total_bookings,
        COALESCE(SUM(b.duration), 0) AS total_hours,
        COALESCE(SUM(b.total_price), 0) AS total_revenue
      FROM fields f
      LEFT JOIN bookings b ON f.id = b.field_id 
        AND b.booking_date BETWEEN ? AND ? 
        AND b.status IN ('dikonfirmasi', 'selesai')
      GROUP BY f.id, f.name, f.type, f.price
      ORDER BY total_revenue DESC
    `;

    const rows = await query(sql, [startDate, endDate]);

    // Buat Workbook Excel
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ArenaLapang System';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Rekap Pendapatan');

    // Header Laporan
    worksheet.mergeCells('A1:F1');
    worksheet.getCell('A1').value = 'REKAP PENDAPATAN PENYEWAAN LAPANGAN - ARENALAPANG';
    worksheet.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF0284C7' } };
    worksheet.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };

    worksheet.mergeCells('A2:F2');
    worksheet.getCell('A2').value = `Periode: ${startDate} s/d ${endDate}`;
    worksheet.getCell('A2').font = { size: 11, italic: true };
    worksheet.getCell('A2').alignment = { vertical: 'middle', horizontal: 'center' };

    worksheet.addRow([]); // Blank row

    // Tabel Kolom
    worksheet.columns = [
      { header: 'No', key: 'no', width: 6 },
      { header: 'Kode Lapangan', key: 'field_id', width: 16 },
      { header: 'Nama Lapangan', key: 'field_name', width: 28 },
      { header: 'Jenis Olahraga', key: 'field_type', width: 18 },
      { header: 'Jumlah Booking', key: 'total_bookings', width: 16 },
      { header: 'Total Durasi (Jam)', key: 'total_hours', width: 18 },
      { header: 'Total Pendapatan (Rp)', key: 'total_revenue', width: 24 },
    ];

    // Styling Header Tabel (Baris ke-4)
    const headerRow = worksheet.getRow(4);
    headerRow.values = ['No', 'Kode Lapangan', 'Nama Lapangan', 'Jenis', 'Jumlah Booking', 'Total Jam', 'Pendapatan (Rp)'];
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0284C7' },
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    let totalAllRevenue = 0;
    let totalAllBookings = 0;
    let totalAllHours = 0;

    rows.forEach((row, index) => {
      const revenue = parseFloat(row.total_revenue || 0);
      const bookings = parseInt(row.total_bookings || 0, 10);
      const hours = parseInt(row.total_hours || 0, 10);

      totalAllRevenue += revenue;
      totalAllBookings += bookings;
      totalAllHours += hours;

      const dataRow = worksheet.addRow([
        index + 1,
        row.field_id,
        row.field_name,
        row.field_type,
        bookings,
        hours,
        revenue,
      ]);

      dataRow.getCell(5).alignment = { horizontal: 'center' };
      dataRow.getCell(6).alignment = { horizontal: 'center' };
      dataRow.getCell(7).numFmt = '#,##0';
      dataRow.getCell(7).alignment = { horizontal: 'right' };
    });

    // Baris Total Keseluruhan
    const summaryRow = worksheet.addRow([
      '',
      '',
      'TOTAL KESELURUHAN',
      '',
      totalAllBookings,
      totalAllHours,
      totalAllRevenue,
    ]);
    summaryRow.font = { bold: true };
    summaryRow.getCell(7).numFmt = '#,##0';
    summaryRow.getCell(7).alignment = { horizontal: 'right' };

    // Border untuk tabel
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber >= 4) {
        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });
      }
    });

    // Catat Audit Log Ekspor
    const actor = req.user ? `${req.user.name} (${req.user.role})` : 'Admin';
    await createAuditLog({
      actor,
      action: 'EXPORT',
      activity: `Ekspor rekap pendapatan ke Excel rentang ${startDate} s/d ${endDate}`,
      userId: req.user?.id,
    });

    // Response Header untuk download file Excel
    const filename = `Rekap_Pendapatan_${startDate}_sd_${endDate}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    return res.end();
  } catch (error) {
    console.error('[exportRevenueExcel Error]', error);
    return res.status(500).json({ ok: false, message: 'Gagal mengekspor laporan ke Excel.' });
  }
};

/**
 * g & h. Ekspor rekap pendapatan ke tampilan Cetak / Print PDF (Browser Print)
 */
export const exportRevenueHtml = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const sql = `
      SELECT 
        f.id AS field_id,
        f.name AS field_name,
        f.type AS field_type,
        f.price AS field_price,
        COUNT(b.id) AS total_bookings,
        COALESCE(SUM(b.duration), 0) AS total_hours,
        COALESCE(SUM(b.total_price), 0) AS total_revenue
      FROM fields f
      LEFT JOIN bookings b ON f.id = b.field_id 
        AND b.booking_date BETWEEN ? AND ? 
        AND b.status IN ('dikonfirmasi', 'selesai')
      GROUP BY f.id, f.name, f.type, f.price
      ORDER BY total_revenue DESC
    `;

    const rows = await query(sql, [startDate, endDate]);
    let totalAllRevenue = 0;
    let totalAllBookings = 0;
    let totalAllHours = 0;

    const tableRows = rows
      .map((r, i) => {
        const rev = parseFloat(r.total_revenue || 0);
        const bks = parseInt(r.total_bookings || 0, 10);
        const hrs = parseInt(r.total_hours || 0, 10);
        totalAllRevenue += rev;
        totalAllBookings += bks;
        totalAllHours += hrs;

        return `
          <tr>
            <td style="text-align: center;">${i + 1}</td>
            <td><strong>${r.field_id}</strong></td>
            <td>${r.field_name}</td>
            <td>${r.field_type}</td>
            <td style="text-align: center;">${bks}</td>
            <td style="text-align: center;">${hrs} Jam</td>
            <td style="text-align: right;">Rp ${rev.toLocaleString('id-ID')}</td>
          </tr>
        `;
      })
      .join('');

    // Catat Audit Log
    const actor = req.user ? `${req.user.name} (${req.user.role})` : 'Admin';
    await createAuditLog({
      actor,
      action: 'EXPORT',
      activity: `Cetak/Ekspor PDF rekap pendapatan rentang ${startDate} s/d ${endDate}`,
      userId: req.user?.id,
    });

    const html = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Laporan Rekap Pendapatan - ArenaLapang</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fff; margin: 0; padding: 40px; color: #1e293b; }
        .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 20px; margin-bottom: 30px; }
        .title { font-size: 22px; font-weight: 800; color: #0f172a; }
        .period { font-size: 14px; color: #64748b; margin-top: 6px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 14px; }
        th, td { border: 1px solid #cbd5e1; padding: 10px 14px; }
        th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
        tfoot tr td { background: #f8fafc; font-weight: 800; }
        .btn-print { display: block; margin: 20px auto; padding: 10px 24px; background: #0284c7; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; font-weight: 600; }
        @media print { .btn-print { display: none; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="title">⚽ ARENALAPANG — LAPORAN REKAP PENDAPATAN</div>
        <div class="period">Periode: <strong>${startDate}</strong> s/d <strong>${endDate}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>No</th>
            <th>Kode</th>
            <th>Nama Lapangan</th>
            <th>Jenis</th>
            <th>Booking</th>
            <th>Durasi</th>
            <th>Total Pendapatan</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4" style="text-align: right;">TOTAL KESELURUHAN:</td>
            <td style="text-align: center;">${totalAllBookings}</td>
            <td style="text-align: center;">${totalAllHours} Jam</td>
            <td style="text-align: right; color: #0284c7;">Rp ${totalAllRevenue.toLocaleString('id-ID')}</td>
          </tr>
        </tfoot>
      </table>

      <button class="btn-print" onclick="window.print()">🖨️ Cetak / Simpan sebagai PDF</button>
    </body>
    </html>
    `;

    return res.send(html);
  } catch (error) {
    console.error('[exportRevenueHtml Error]', error);
    return res.status(500).send('Gagal membuat laporan cetak.');
  }
};
