-- ============================================================================
-- DonorCircle – Module 01: Core Users Table (MySQL 8)
-- Authentication accounts for DONOR, ORGANIZER, and single ADMIN roles.
-- Single ADMIN constraint is enforced at the application layer.
-- ============================================================================

USE donorcircle_db;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('DONOR', 'ORGANIZER', 'ADMIN') NOT NULL,
  account_status ENUM('ACTIVE', 'PENDING', 'REJECTED', 'SUSPENDED', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  rejection_reason TEXT NULL,
  privacy_consent TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_mobile (mobile_number),
  INDEX idx_users_role_status (role, account_status)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
