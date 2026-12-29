-- ============================================================================
-- DonorCircle – Module 02: Donor & Organizer Profile Tables (MySQL 8)
-- Separate profile tables enforce role-specific fields and privacy boundaries.
-- ============================================================================

USE donorcircle_db;

CREATE TABLE IF NOT EXISTS donor_profiles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  date_of_birth DATE NOT NULL,
  gender VARCHAR(32) NULL,
  blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  city VARCHAR(100) NOT NULL,
  area VARCHAR(120) NOT NULL,
  address TEXT NULL,
  emergency_alerts_enabled TINYINT(1) NOT NULL DEFAULT 1,
  camp_reminders_enabled TINYINT(1) NOT NULL DEFAULT 1,
  hide_profile_from_non_camp_organizers TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_donor_user (user_id),
  INDEX idx_donor_blood_city (blood_group, city),
  INDEX idx_donor_city (city),
  CONSTRAINT fk_donor_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organizer_profiles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  organization_name VARCHAR(180) NOT NULL,
  contact_person VARCHAR(150) NOT NULL,
  organization_type VARCHAR(80) NOT NULL,
  license_reference VARCHAR(120) NULL,
  city VARCHAR(100) NOT NULL,
  address TEXT NOT NULL,
  verification_status ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING',
  verification_notes TEXT NULL,
  approved_by_user_id BIGINT NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_user (user_id),
  INDEX idx_org_status_city (verification_status, city),
  CONSTRAINT fk_org_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_org_approved_by FOREIGN KEY (approved_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
