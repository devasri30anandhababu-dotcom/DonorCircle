-- ============================================================================
-- DonorCircle – Community Donation Camp Management System
-- MySQL 8 Relational Database Schema
-- Compatible with MySQL Workbench 8.0+
-- ============================================================================

CREATE DATABASE IF NOT EXISTS donorcircle_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE donorcircle_db;

-- 1. users: Core authentication & role table (single ADMIN enforced at app layer)
CREATE TABLE users (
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
) ENGINE=InnoDB;

-- 2. donor_profiles: Donor-specific details (never publicly exposed)
CREATE TABLE donor_profiles (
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
  CONSTRAINT fk_donor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 3. organizer_profiles: Verified camp organizer organizations
CREATE TABLE organizer_profiles (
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
  CONSTRAINT fk_org_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_org_approved_by FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 4. donation_camps: Community donation camps created by approved organizers
CREATE TABLE donation_camps (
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
  CONSTRAINT fk_camp_organizer FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_camp_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_camp_capacity CHECK (max_capacity > 0)
) ENGINE=InnoDB;

-- 5. camp_registrations: Donor registrations for donation camps
CREATE TABLE camp_registrations (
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
  CONSTRAINT fk_reg_camp FOREIGN KEY (camp_id) REFERENCES donation_camps(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reg_donor FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reg_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 6. donation_records: Verified completed donations recorded by organizer/admin
CREATE TABLE donation_records (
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
  CONSTRAINT fk_rec_registration FOREIGN KEY (registration_id) REFERENCES camp_registrations(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rec_camp FOREIGN KEY (camp_id) REFERENCES donation_camps(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rec_donor FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rec_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 7. emergency_blood_requests: Verified urgent blood requests
CREATE TABLE emergency_blood_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  created_by_user_id BIGINT NOT NULL,
  organization_name VARCHAR(180) NOT NULL,
  required_blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  units_needed INT NOT NULL DEFAULT 1,
  city VARCHAR(100) NOT NULL,
  required_date DATE NOT NULL,
  urgency ENUM('STANDARD','HIGH','CRITICAL') NOT NULL DEFAULT 'HIGH',
  status ENUM('PENDING_VERIFICATION','APPROVED','REJECTED','FULFILLED','EXPIRED') NOT NULL DEFAULT 'PENDING_VERIFICATION',
  contact_instructions TEXT NOT NULL,
  clinical_reference VARCHAR(120) NULL,
  review_notes TEXT NULL,
  verified_by_user_id BIGINT NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_emg_status_group_city (status, required_blood_group, city),
  INDEX idx_emg_date (required_date),
  CONSTRAINT fk_emg_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_emg_verifier FOREIGN KEY (verified_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_emg_units CHECK (units_needed > 0)
) ENGINE=InnoDB;

-- 8. emergency_responses: Voluntary donor availability responses
CREATE TABLE emergency_responses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT NOT NULL,
  donor_id BIGINT NOT NULL,
  availability_note TEXT NULL,
  status ENUM('VOLUNTEERED','WITHDRAWN','ACKNOWLEDGED') NOT NULL DEFAULT 'VOLUNTEERED',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_emg_resp (request_id, donor_id),
  INDEX idx_emg_resp_donor (donor_id),
  CONSTRAINT fk_emgr_request FOREIGN KEY (request_id) REFERENCES emergency_blood_requests(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_emgr_donor FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 9. notifications: In-app user notifications
CREATE TABLE notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  type ENUM(
    'CAMP_REGISTRATION','REGISTRATION_APPROVED','REGISTRATION_REJECTED',
    'CAMP_UPDATED','CAMP_CANCELLED','DONATION_COMPLETED',
    'EMERGENCY_REQUEST','ORGANIZER_APPROVED','ORGANIZER_REJECTED',
    'COMPLAINT_UPDATE'
  ) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  reference_type VARCHAR(50) NULL,
  reference_id BIGINT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user_read (user_id, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 10. complaints: Support inquiries & platform complaints
CREATE TABLE complaints (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  submitted_by_user_id BIGINT NULL,
  reporter_name VARCHAR(150) NOT NULL,
  reporter_email VARCHAR(190) NOT NULL,
  category VARCHAR(80) NOT NULL,
  subject VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('OPEN','IN_PROGRESS','RESOLVED','REJECTED') NOT NULL DEFAULT 'OPEN',
  resolution_notes TEXT NULL,
  handled_by_user_id BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_complaints_status (status, created_at),
  CONSTRAINT fk_cmp_user FOREIGN KEY (submitted_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_cmp_handler FOREIGN KEY (handled_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 11. activity_history: Immutable audit trail for platform actions
CREATE TABLE activity_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL,
  actor_role VARCHAR(30) NULL,
  actor_name VARCHAR(150) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NULL,
  entity_id BIGINT NULL,
  details TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_act_created (created_at),
  INDEX idx_act_action (action),
  CONSTRAINT fk_act_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
