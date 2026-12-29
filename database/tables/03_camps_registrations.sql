-- ============================================================================
-- DonorCircle – Module 03: Camps & Registrations Tables (MySQL 8)
-- Manages community donation camps and donor slot registrations.
-- ============================================================================

USE donorcircle_db;

CREATE TABLE IF NOT EXISTS donation_camps (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  organizer_id BIGINT NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  camp_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  venue_name VARCHAR(180) NOT NULL,
  full_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  max_capacity INT NOT NULL,
  required_blood_groups VARCHAR(100) NULL,
  contact_info VARCHAR(190) NOT NULL,
  donor_instructions TEXT NULL,
  status ENUM('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING_APPROVAL',
  review_reason TEXT NULL,
  reviewed_by_user_id BIGINT NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_camps_status_date (status, camp_date),
  INDEX idx_camps_city (city),
  INDEX idx_camps_organizer (organizer_id),
  CONSTRAINT fk_camp_organizer FOREIGN KEY (organizer_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_camp_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL,
  CONSTRAINT chk_camp_capacity CHECK (max_capacity > 0)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_registrations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  camp_id BIGINT NOT NULL,
  donor_id BIGINT NOT NULL,
  registration_code VARCHAR(40) NOT NULL,
  status ENUM('PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
  attendance_marked TINYINT(1) NOT NULL DEFAULT 0,
  rejection_reason TEXT NULL,
  donor_notes TEXT NULL,
  reviewed_by_user_id BIGINT NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reg_code (registration_code),
  UNIQUE KEY uq_reg_camp_donor (camp_id, donor_id),
  INDEX idx_reg_donor_status (donor_id, status),
  INDEX idx_reg_camp_status (camp_id, status),
  CONSTRAINT fk_reg_camp FOREIGN KEY (camp_id) REFERENCES donation_camps(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reg_donor FOREIGN KEY (donor_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reg_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
