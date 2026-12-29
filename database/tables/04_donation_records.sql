-- ============================================================================
-- DonorCircle – Module 04: Verified Donation Records Table (MySQL 8)
-- Immutable medically confirmed donation outcomes linked 1:1 to registrations.
-- ============================================================================

USE donorcircle_db;

CREATE TABLE IF NOT EXISTS donation_records (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT NOT NULL,
  camp_id BIGINT NOT NULL,
  donor_id BIGINT NOT NULL,
  recorded_by_user_id BIGINT NOT NULL,
  donation_date DATE NOT NULL,
  screening_outcome VARCHAR(255) NOT NULL,
  completion_status ENUM('COMPLETED','DEFERRED','CANCELLED') NOT NULL DEFAULT 'COMPLETED',
  medical_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_record_registration (registration_id),
  INDEX idx_record_donor_date (donor_id, donation_date),
  INDEX idx_record_camp (camp_id),
  CONSTRAINT fk_rec_registration FOREIGN KEY (registration_id) REFERENCES camp_registrations(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rec_camp FOREIGN KEY (camp_id) REFERENCES donation_camps(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rec_donor FOREIGN KEY (donor_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rec_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
