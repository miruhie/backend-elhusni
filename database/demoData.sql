-- El-Husni Center demo data; MySQL 8+
-- Seed is repeatable: fixed IDs and ON DUPLICATE KEY UPDATE.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS school_configuration (
  configuration_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_name VARCHAR(160) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  timezone_name VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS users (
  user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','parent') NOT NULL,
  phone VARCHAR(32) NULL,
  avatar VARCHAR(512) NULL,
  theme ENUM('light','dark') NOT NULL DEFAULT 'light',
  notification_preferences JSON NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS students (
  student_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  student_number VARCHAR(32) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  grade_name VARCHAR(32) NOT NULL,
  parent_user_id BIGINT UNSIGNED NULL,
  student_status ENUM('active','inactive','graduated') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_students_parent FOREIGN KEY (parent_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_students_name (full_name), INDEX idx_students_grade (grade_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS invoices (
  invoice_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  student_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  billing_period VARCHAR(40) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  amount_due DECIMAL(14,2) NOT NULL,
  due_date DATE NULL,
  invoice_status ENUM('unpaid','pending_verification','paid','cancelled') NOT NULL DEFAULT 'unpaid',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_invoices_student FOREIGN KEY (student_id) REFERENCES students(student_id),
  INDEX idx_invoices_status_due (invoice_status,due_date), INDEX idx_invoices_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payment_methods (
  payment_method_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  method_code VARCHAR(40) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  method_type ENUM('virtual_account','qris','bank_transfer') NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payments (
  payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_reference VARCHAR(48) NOT NULL UNIQUE,
  invoice_id BIGINT UNSIGNED NOT NULL,
  payment_method_id BIGINT UNSIGNED NULL,
  amount_paid DECIMAL(14,2) NOT NULL,
  paid_at DATETIME NULL,
  payment_status ENUM('initiated','submitted','pending_verification','verified','rejected','failed') NOT NULL,
  proof_file_name VARCHAR(255) NULL,
  proof_storage_key VARCHAR(512) NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  rejection_reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id),
  CONSTRAINT fk_payments_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods(payment_method_id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_verifier FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_payments_status_created (payment_status,created_at), INDEX idx_payments_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS receipts (
  receipt_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(40) NOT NULL UNIQUE,
  payment_id BIGINT UNSIGNED NOT NULL UNIQUE,
  issued_at DATETIME NOT NULL,
  CONSTRAINT fk_receipts_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_log_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  action_code VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_audit_entity (entity_type,entity_id), INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO school_configuration (configuration_id,school_name,academic_year,currency_code,timezone_name)
VALUES (1,'El-Husni Center','2024/2025','IDR','Asia/Jakarta')
ON DUPLICATE KEY UPDATE school_name=VALUES(school_name), academic_year=VALUES(academic_year);

INSERT INTO bimbel_settings (bimbel_setting_id,bimbel_name,bimbel_address,bimbel_phone,payment_due_days,late_fee_amount,bank_account_info,auto_reminder_enabled)
VALUES (1,'El-Husni Center','Alamat bimbel belum diatur',NULL,10,0.00,'',TRUE)
ON DUPLICATE KEY UPDATE bimbel_name=VALUES(bimbel_name);

-- Password hash placeholders: replace with hashes generated by the application before any real login.
INSERT INTO users (user_id,full_name,email,username,password_hash,role,phone) VALUES
(1,'Aditya Rahman','aditya.rahman@el-husni.sch.id','aditya.rahman','$2b$12$REPLACE_WITH_REAL_BCRYPT_HASH_ADMIN','admin',NULL),
(2,'Siti Rahma','siti.rahma@example.test','siti.rahma','$2b$12$REPLACE_WITH_REAL_BCRYPT_HASH_PARENT','parent','081200000001')
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name), email=VALUES(email), username=VALUES(username);

INSERT INTO students (student_id,student_number,full_name,grade_name,parent_user_id,student_status) VALUES
(1,'HS-2024-018','Nadia Azzahra','Kelas 5A',2,'active'),
(2,'HS-2023-064','Muhammad Farhan','Kelas 6B',NULL,'active'),
(3,'HS-2025-102','Aisyah Rahma','Kelas 4A',NULL,'active'),
(4,'HS-2024-039','Zahra Amalia','Kelas 5B',NULL,'active'),
(5,'HS-2022-011','Rafi Kurniawan','Kelas 6A',NULL,'active')
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name),grade_name=VALUES(grade_name),student_status=VALUES(student_status);

INSERT INTO payment_methods (payment_method_id,method_code,display_name,method_type,is_enabled) VALUES
(1,'va_bca','Virtual account BCA','virtual_account',TRUE),
(2,'va_bsi','Virtual account BSI','virtual_account',TRUE),
(3,'qris','QRIS','qris',TRUE),
(4,'bank_transfer','Transfer bank','bank_transfer',TRUE)
ON DUPLICATE KEY UPDATE display_name=VALUES(display_name),is_enabled=VALUES(is_enabled);

INSERT INTO invoices (invoice_id,invoice_number,student_id,title,billing_period,academic_year,amount_due,due_date,invoice_status) VALUES
(1,'INV-2025-0001',1,'SPP Bulan Mei 2025','2025-05','2024/2025',850000.00,'2025-05-10','pending_verification'),
(2,'INV-2025-0002',2,'Uang kegiatan','2025-05','2024/2025',275000.00,NULL,'paid'),
(3,'INV-2025-0003',3,'SPP Bulan Mei 2025','2025-05','2024/2025',850000.00,'2025-05-10','unpaid'),
(4,'INV-2025-0004',4,'SPP Bulan Mei 2025','2025-05','2024/2025',850000.00,'2025-05-10','pending_verification'),
(5,'INV-2025-0005',5,'SPP Bulan Mei 2025','2025-05','2024/2025',850000.00,'2025-05-10','paid'),
(6,'INV-2025-0006',1,'SPP Bulan April 2025','2025-04','2024/2025',850000.00,'2025-04-10','paid'),
(7,'INV-2025-0007',1,'SPP Bulan Maret 2025','2025-03','2024/2025',850000.00,'2025-03-10','paid'),
(8,'INV-2025-0008',1,'Buku Paket Semester 2','2025-S2','2024/2025',320000.00,NULL,'paid')
ON DUPLICATE KEY UPDATE title=VALUES(title),amount_due=VALUES(amount_due),invoice_status=VALUES(invoice_status);

INSERT INTO payments (payment_id,payment_reference,invoice_id,payment_method_id,amount_paid,paid_at,payment_status,proof_file_name) VALUES
(1,'PAY-2025-0001',1,NULL,850000.00,NULL,'pending_verification',NULL),
(2,'PAY-2025-0002',2,1,275000.00,'2025-05-08 08:15:00','verified',NULL),
(3,'PAY-2025-0003',3,NULL,0.00,NULL,'initiated',NULL),
(4,'PAY-2025-0004',4,NULL,850000.00,NULL,'pending_verification',NULL),
(5,'PAY-2025-0005',5,4,850000.00,'2025-05-01 16:30:00','verified',NULL),
(6,'PAY-2025-0006',6,1,850000.00,'2025-04-10 10:00:00','verified',NULL),
(7,'PAY-2025-0007',7,2,850000.00,'2025-03-08 09:00:00','verified',NULL),
(8,'PAY-2025-0008',8,3,320000.00,'2025-02-18 12:00:00','verified',NULL)
ON DUPLICATE KEY UPDATE amount_paid=VALUES(amount_paid),payment_status=VALUES(payment_status);

INSERT INTO receipts (receipt_id,receipt_number,payment_id,issued_at) VALUES
(1,'EH-2025-0418',6,'2025-04-10 10:00:00'),
(2,'EH-2025-0508',2,'2025-05-08 08:15:00'),
(3,'EH-2025-0501',5,'2025-05-01 16:30:00'),
(4,'EH-2025-0308',7,'2025-03-08 09:00:00'),
(5,'EH-2025-0218',8,'2025-02-18 12:00:00')
ON DUPLICATE KEY UPDATE issued_at=VALUES(issued_at);
