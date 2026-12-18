-- Additive account preferences, bimbel defaults, and academic periods.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS theme_preference VARCHAR(10) NULL DEFAULT NULL;

ALTER TABLE bimbel_settings
  ADD COLUMN IF NOT EXISTS default_spp_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS due_day TINYINT UNSIGNED NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS academic_periods (
  academic_period_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  academic_year VARCHAR(20) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_academic_period_year (academic_year),
  UNIQUE KEY uq_academic_period_start (start_date),
  CONSTRAINT fk_academic_period_creator FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_academic_period_dates (start_date, end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
