-- Run once against an existing El-Husni Center database (MySQL 8+).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar VARCHAR(512) NULL AFTER phone,
  ADD COLUMN IF NOT EXISTS theme ENUM('light','dark') NOT NULL DEFAULT 'light' AFTER avatar,
  ADD COLUMN IF NOT EXISTS notification_preferences JSON NULL AFTER theme;

CREATE TABLE IF NOT EXISTS bimbel_settings (
  bimbel_setting_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  bimbel_name VARCHAR(160) NOT NULL,
  bimbel_address VARCHAR(500) NOT NULL,
  bimbel_phone VARCHAR(32) NULL,
  payment_due_days SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  late_fee_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  bank_account_info VARCHAR(2000) NOT NULL DEFAULT '',
  auto_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO bimbel_settings
  (bimbel_setting_id, bimbel_name, bimbel_address, bimbel_phone, payment_due_days, late_fee_amount, bank_account_info, auto_reminder_enabled)
SELECT 1, 'El-Husni Center', 'Alamat bimbel belum diatur', NULL, 10, 0.00, '', TRUE
 WHERE NOT EXISTS (SELECT 1 FROM bimbel_settings);
