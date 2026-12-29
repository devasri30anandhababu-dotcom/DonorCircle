-- ============================================================================
-- DonorCircle – Domain Validation CHECK Constraints (MySQL 8.0.16+)
-- Reinforces business rules inside the relational layer alongside API checks.
-- ============================================================================

USE donorcircle_db;

-- Ensure camp end time is strictly after start time
ALTER TABLE donation_camps
  ADD CONSTRAINT chk_camp_time_window
  CHECK (end_time > start_time);

-- Ensure camp capacity stays within safe realistic bounds
ALTER TABLE donation_camps
  ADD CONSTRAINT chk_camp_capacity_upper
  CHECK (max_capacity BETWEEN 1 AND 5000);

-- Ensure emergency blood requests stay within practical unit ranges
ALTER TABLE emergency_blood_requests
  ADD CONSTRAINT chk_emg_units_range
  CHECK (units_needed BETWEEN 1 AND 50);

-- Ensure notification read flag is strictly boolean (0 or 1)
ALTER TABLE notifications
  ADD CONSTRAINT chk_notif_is_read_bool
  CHECK (is_read IN (0, 1));

-- Ensure registration attendance flag is strictly boolean (0 or 1)
ALTER TABLE camp_registrations
  ADD CONSTRAINT chk_reg_attendance_bool
  CHECK (attendance_marked IN (0, 1));
