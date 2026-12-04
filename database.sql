-- =======================================================
-- Database Schema untuk ArenaLapang (MySQL / phpMyAdmin)
-- =======================================================

CREATE DATABASE IF NOT EXISTS `arenalapang_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `arenalapang_db`;

-- 1. Tabel users (Pengguna: Admin, Petugas, Penyewa)
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `username` VARCHAR(100) NOT NULL UNIQUE,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NULL UNIQUE,
  `phone` VARCHAR(25) NULL,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'petugas', 'penyewa') NOT NULL DEFAULT 'penyewa',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Tabel fields (Data Lapangan & Tarif)
CREATE TABLE IF NOT EXISTS `fields` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `type` VARCHAR(50) NOT NULL,
  `price` DECIMAL(12, 2) NOT NULL,
  `open_hour` INT NOT NULL DEFAULT 8,
  `close_hour` INT NOT NULL DEFAULT 22,
  `status` ENUM('Aktif', 'Perbaikan', 'Nonaktif') NOT NULL DEFAULT 'Aktif',
  `info` VARCHAR(255) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Tabel bookings (Pemesanan & Jadwal)
CREATE TABLE IF NOT EXISTS `bookings` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(50) NULL,
  `customer_name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(25) NOT NULL,
  `field_id` VARCHAR(50) NOT NULL,
  `booking_date` DATE NOT NULL,
  `start_hour` INT NOT NULL,
  `end_hour` INT NOT NULL,
  `duration` INT NOT NULL,
  `hours_json` TEXT NULL,
  `total_price` DECIMAL(12, 2) NOT NULL,
  `status` ENUM('menunggu_pembayaran', 'dikonfirmasi', 'selesai', 'dibatalkan') NOT NULL DEFAULT 'menunggu_pembayaran',
  `created_by` VARCHAR(50) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX (`booking_date`),
  INDEX (`field_id`),
  INDEX (`user_id`),
  INDEX (`status`),
  CONSTRAINT `fk_booking_field` FOREIGN KEY (`field_id`) REFERENCES `fields` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_booking_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Tabel audit_logs (Riwayat Aktivitas & Keamanan)
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(50) NULL,
  `actor` VARCHAR(150) NOT NULL,
  `action` VARCHAR(50) NOT NULL,
  `activity` TEXT NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (`action`),
  INDEX (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
