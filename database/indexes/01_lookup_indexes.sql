-- ============================================================================
-- DonorCircle – Supplemental Lookup Indexes (MySQL 8)
-- Accelerates high-frequency donor discovery, camp filtering & alert matching.
-- Run after database/schema.sql.
-- ============================================================================

USE donorcircle_db;

-- Speeds up public camp search filtered by status, city, and upcoming date
CREATE INDEX idx_camps_status_city_date
  ON donation_camps (status, city, camp_date);

-- Speeds up emergency alert matching for opt-in donors by city & blood group
CREATE INDEX idx_donor_alerts_city_group
  ON donor_profiles (emergency_alerts_enabled, city, blood_group);

-- Speeds up organizer registration approval queue sorting
CREATE INDEX idx_reg_camp_status_created
  ON camp_registrations (camp_id, status, created_at);

-- Speeds up unread notification badge counts and recent feed pagination
CREATE INDEX idx_notif_user_created
  ON notifications (user_id, created_at);

-- Speeds up emergency response status filtering per request
CREATE INDEX idx_emg_resp_request_status
  ON emergency_responses (request_id, status);
