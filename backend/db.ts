import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;

function scryptHashRaw(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPathEnv = process.env.DB_PATH?.trim();
  const dbPath = dbPathEnv || path.resolve(process.cwd(), 'data', 'donorcircle.db');
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode = WAL;`);
  db.exec(`PRAGMA foreign_keys = ON;`);
  db.exec(`PRAGMA busy_timeout = 5000;`);

  initSchema(db);
  syncAdminFromEnv(db);
  seedSampleDataIfEmpty(db);

  dbInstance = db;
  return db;
}

export function runInTransaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      mobile_number TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('DONOR', 'ORGANIZER', 'ADMIN')),
      account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'PENDING', 'REJECTED', 'SUSPENDED', 'INACTIVE')),
      rejection_reason TEXT,
      privacy_consent INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, account_status);

    CREATE TABLE IF NOT EXISTS auth_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON auth_sessions(user_id);

    CREATE TABLE IF NOT EXISTS donor_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      date_of_birth TEXT NOT NULL,
      gender TEXT,
      blood_group TEXT NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      city TEXT NOT NULL,
      area TEXT NOT NULL,
      address TEXT,
      emergency_alerts_enabled INTEGER NOT NULL DEFAULT 1,
      camp_reminders_enabled INTEGER NOT NULL DEFAULT 1,
      hide_profile_from_non_camp_organizers INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_donor_blood_city ON donor_profiles(blood_group, city);
    CREATE INDEX IF NOT EXISTS idx_donor_city ON donor_profiles(city);

    CREATE TABLE IF NOT EXISTS organizer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      organization_name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      organization_type TEXT NOT NULL,
      license_reference TEXT,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','APPROVED','REJECTED','SUSPENDED')),
      verification_notes TEXT,
      approved_by_user_id INTEGER,
      approved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_org_status_city ON organizer_profiles(verification_status, city);

    CREATE TABLE IF NOT EXISTS donation_camps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organizer_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      camp_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      venue_name TEXT NOT NULL,
      full_address TEXT NOT NULL,
      city TEXT NOT NULL,
      max_capacity INTEGER NOT NULL CHECK (max_capacity > 0),
      required_blood_groups TEXT,
      contact_info TEXT NOT NULL,
      donor_instructions TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','CANCELLED','COMPLETED')),
      review_reason TEXT,
      reviewed_by_user_id INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_camps_status_date ON donation_camps(status, camp_date);
    CREATE INDEX IF NOT EXISTS idx_camps_city ON donation_camps(city);
    CREATE INDEX IF NOT EXISTS idx_camps_organizer ON donation_camps(organizer_id);

    CREATE TABLE IF NOT EXISTS camp_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      camp_id INTEGER NOT NULL,
      donor_id INTEGER NOT NULL,
      registration_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED')),
      attendance_marked INTEGER NOT NULL DEFAULT 0,
      rejection_reason TEXT,
      donor_notes TEXT,
      reviewed_by_user_id INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (camp_id, donor_id),
      FOREIGN KEY (camp_id) REFERENCES donation_camps(id) ON DELETE CASCADE,
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reg_donor_status ON camp_registrations(donor_id, status);
    CREATE INDEX IF NOT EXISTS idx_reg_camp_status ON camp_registrations(camp_id, status);

    CREATE TABLE IF NOT EXISTS donation_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_id INTEGER NOT NULL UNIQUE,
      camp_id INTEGER NOT NULL,
      donor_id INTEGER NOT NULL,
      recorded_by_user_id INTEGER NOT NULL,
      donation_date TEXT NOT NULL,
      screening_outcome TEXT NOT NULL,
      completion_status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (completion_status IN ('COMPLETED','DEFERRED','CANCELLED')),
      medical_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (registration_id) REFERENCES camp_registrations(id) ON DELETE RESTRICT,
      FOREIGN KEY (camp_id) REFERENCES donation_camps(id) ON DELETE RESTRICT,
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_record_donor_date ON donation_records(donor_id, donation_date);
    CREATE INDEX IF NOT EXISTS idx_record_camp ON donation_records(camp_id);

    CREATE TABLE IF NOT EXISTS emergency_blood_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_by_user_id INTEGER NOT NULL,
      organization_name TEXT NOT NULL,
      required_blood_group TEXT NOT NULL CHECK (required_blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      units_needed INTEGER NOT NULL DEFAULT 1 CHECK (units_needed > 0),
      city TEXT NOT NULL,
      required_date TEXT NOT NULL,
      urgency TEXT NOT NULL DEFAULT 'HIGH' CHECK (urgency IN ('STANDARD','HIGH','CRITICAL')),
      status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK (status IN ('PENDING_VERIFICATION','APPROVED','REJECTED','FULFILLED','EXPIRED')),
      contact_instructions TEXT NOT NULL,
      clinical_reference TEXT,
      review_notes TEXT,
      verified_by_user_id INTEGER,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (verified_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_emg_status_group_city ON emergency_blood_requests(status, required_blood_group, city);

    CREATE TABLE IF NOT EXISTS emergency_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      donor_id INTEGER NOT NULL,
      availability_note TEXT,
      status TEXT NOT NULL DEFAULT 'VOLUNTEERED' CHECK (status IN ('VOLUNTEERED','WITHDRAWN','ACKNOWLEDGED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (request_id, donor_id),
      FOREIGN KEY (request_id) REFERENCES emergency_blood_requests(id) ON DELETE CASCADE,
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN (
        'CAMP_REGISTRATION','REGISTRATION_APPROVED','REGISTRATION_REJECTED',
        'CAMP_UPDATED','CAMP_CANCELLED','DONATION_COMPLETED',
        'EMERGENCY_REQUEST','ORGANIZER_APPROVED','ORGANIZER_REJECTED',
        'COMPLAINT_UPDATE'
      )),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      reference_type TEXT,
      reference_id INTEGER,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_notif_user_read ON notifications(user_id, is_read, created_at);

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submitted_by_user_id INTEGER,
      reporter_name TEXT NOT NULL,
      reporter_email TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','RESOLVED','REJECTED')),
      resolution_notes TEXT,
      handled_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (submitted_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (handled_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status, created_at);

    CREATE TABLE IF NOT EXISTS activity_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      actor_role TEXT,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_act_created ON activity_history(created_at);
  `);
}

function syncAdminFromEnv(db: DatabaseSync): void {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!envPassword) return;

  const email = envEmail || 'admin@donorcircle.local';
  const existing = db.prepare(`SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`).get() as { id: number } | undefined;
  const passwordHash = scryptHashRaw(envPassword);

  if (existing) {
    db.prepare(
      `UPDATE users SET email = ?, password_hash = ?, account_status = 'ACTIVE', updated_at = datetime('now') WHERE id = ?`
    ).run(email, passwordHash, existing.id);
  } else {
    db.prepare(
      `INSERT INTO users (full_name, email, mobile_number, password_hash, role, account_status, privacy_consent)
       VALUES (?, ?, ?, ?, 'ADMIN', 'ACTIVE', 1)`
    ).run('Platform Administrator', email, '9000000000', passwordHash);
  }
}

export function isAdminSetupRequired(): boolean {
  const db = getDb();
  if (process.env.ADMIN_PASSWORD?.trim()) return false;
  const row = db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN'`).get() as { cnt: number };
  return row.cnt === 0;
}

export function logActivity(
  userId: number | null,
  actorRole: string | null,
  actorName: string,
  action: string,
  entityType: string | null,
  entityId: number | null,
  details: string | null
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO activity_history (user_id, actor_role, actor_name, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, actorRole, actorName, action, entityType, entityId, details);
}

export function pushNotification(
  userId: number,
  type:
    | 'CAMP_REGISTRATION'
    | 'REGISTRATION_APPROVED'
    | 'REGISTRATION_REJECTED'
    | 'CAMP_UPDATED'
    | 'CAMP_CANCELLED'
    | 'DONATION_COMPLETED'
    | 'EMERGENCY_REQUEST'
    | 'ORGANIZER_APPROVED'
    | 'ORGANIZER_REJECTED'
    | 'COMPLAINT_UPDATE',
  title: string,
  message: string,
  referenceType: string | null = null,
  referenceId: number | null = null
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO notifications (user_id, type, title, message, reference_type, reference_id)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, type, title, message, referenceType, referenceId);
}

function addDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function seedSampleDataIfEmpty(db: DatabaseSync): void {
  const orgCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM organizer_profiles`).get() as { cnt: number }).cnt;
  if (orgCount > 0) return;

  // Seeded directory records use non-loginable random password hashes (never hardcoded credentials)
  const lockedHash = () => scryptHashRaw(crypto.randomBytes(24).toString('hex'));

  db.exec('BEGIN IMMEDIATE');
  try {
    const insertUser = db.prepare(
      `INSERT INTO users (full_name, email, mobile_number, password_hash, role, account_status, privacy_consent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    );

    const org1 = Number(
      insertUser.run('Red Ribbon Civic Trust', 'ops@redribboncivic.org', '9840200101', lockedHash(), 'ORGANIZER', 'ACTIVE', addDays(-140) + ' 09:00:00').lastInsertRowid
    );
    const org2 = Number(
      insertUser.run('Metro Lifeline Blood Bank', 'drive@metrolifeline.org', '9840200102', lockedHash(), 'ORGANIZER', 'ACTIVE', addDays(-110) + ' 10:30:00').lastInsertRowid
    );
    const org3 = Number(
      insertUser.run('St. Jude Blood Foundation', 'camps@stjudefoundation.org', '9840200103', lockedHash(), 'ORGANIZER', 'PENDING', addDays(-4) + ' 14:15:00').lastInsertRowid
    );

    const insertOrg = db.prepare(
      `INSERT INTO organizer_profiles (user_id, organization_name, contact_person, organization_type, license_reference, city, address, verification_status, verification_notes, approved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertOrg.run(org1, 'Red Ribbon Civic Trust', 'Dr. Karthik Raman', 'Non-Profit Blood Trust', 'TN-NGO-2024-0842', 'Chennai', '16 Cathedral Road, Gopalapuram, Chennai', 'APPROVED', 'Registration verified against state health registry.', addDays(-138) + ' 11:00:00');
    insertOrg.run(org2, 'Metro Lifeline Blood Bank', 'Ananya Deshmukh', 'Licensed Blood Bank', 'KA-BB-2023-1129', 'Bengaluru', '44 Residency Road, Shanthala Nagar, Bengaluru', 'APPROVED', 'Annual blood bank license verified.', addDays(-108) + ' 16:00:00');
    insertOrg.run(org3, 'St. Jude Blood Foundation', 'Hannah Joseph', 'Hospital Blood Bank', 'MH-BB-2025-0418', 'Pune', '88 Koregaon Park Avenue, Pune', 'PENDING', null, null);

    const donorSeeds: Array<[string, string, string, string, string, string, string, string, string]> = [
      ['Meera Krishnan', 'meera.k@community.org', '9840100101', '1994-05-14', 'Female', 'O+', 'Chennai', 'Adyar', '24 Gandhi Nagar'],
      ['Arjun Nair', 'arjun.n@community.org', '9840100102', '1991-11-02', 'Male', 'A+', 'Bengaluru', 'Indiranagar', '118 12th Main'],
      ['Priya Sundaram', 'priya.s@community.org', '9840100103', '1997-08-21', 'Female', 'B-', 'Chennai', 'Anna Nagar', '42 3rd Avenue'],
      ['Rohan Kulkarni', 'rohan.k@community.org', '9840100104', '1989-02-19', 'Male', 'O-', 'Pune', 'Baner', '14 High Street'],
      ['Divya Menon', 'divya.m@community.org', '9840100105', '1996-07-08', 'Female', 'AB+', 'Bengaluru', 'Koramangala', '72 4th Block'],
      ['Siddharth Rao', 'siddharth.r@community.org', '9840100106', '1993-04-30', 'Male', 'B+', 'Hyderabad', 'Banjara Hills', '19 Road No 12'],
      ['Kavya Iyer', 'kavya.i@community.org', '9840100107', '1995-09-12', 'Female', 'A-', 'Chennai', 'Velachery', '51 Bypass Road'],
      ['Vikram Patel', 'vikram.p@community.org', '9840100108', '1990-12-03', 'Male', 'O+', 'Pune', 'Viman Nagar', '9 Clover Park'],
    ];

    const donorIds: number[] = [];
    const insertDonorProfile = db.prepare(
      `INSERT INTO donor_profiles (user_id, date_of_birth, gender, blood_group, city, area, address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    donorSeeds.forEach((d, idx) => {
      const uid = Number(
        insertUser.run(d[0], d[1], d[2], lockedHash(), 'DONOR', 'ACTIVE', addDays(-(90 - idx * 8)) + ' 10:00:00').lastInsertRowid
      );
      insertDonorProfile.run(uid, d[3], d[4], d[5], d[6], d[7], d[8]);
      donorIds.push(uid);
    });

    const insertCamp = db.prepare(
      `INSERT INTO donation_camps (organizer_id, title, description, camp_date, start_time, end_time, venue_name, full_address, city, max_capacity, required_blood_groups, contact_info, donor_instructions, status, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const camp1 = Number(
      insertCamp.run(
        org1,
        'Adyar Civic Hall Voluntary Blood Drive',
        'Quarterly community blood donation drive staffed by certified phlebotomists and medical screening officers.',
        addDays(8), '09:00', '15:30',
        'Adyar Community Auditorium', '10 Sardar Patel Road, Adyar, Chennai', 'Chennai',
        60, 'O+,O-,A+,B+', 'camps@redribboncivic.org · +91 44 2441 8800',
        'Have a light meal and hydrate well before arrival. Bring a valid photo ID for on-site medical screening.',
        'APPROVED', addDays(-12) + ' 10:00:00'
      ).lastInsertRowid
    );
    const camp2 = Number(
      insertCamp.run(
        org2,
        'Indiranagar Health Center Morning Camp',
        'Neighbourhood voluntary whole-blood camp supporting municipal trauma centers and maternal care units.',
        addDays(15), '08:30', '14:00',
        'Indiranagar Civic Health Wing', '100 Feet Road, HAL 2nd Stage, Bengaluru', 'Bengaluru',
        45, 'A+,A-,O-,AB+', 'drive@metrolifeline.org · +91 80 4120 5590',
        'Please arrive 15 minutes before your preferred window. On-site clinicians perform all screening checks.',
        'APPROVED', addDays(-9) + ' 15:20:00'
      ).lastInsertRowid
    );
    const camp3 = Number(
      insertCamp.run(
        org1,
        'Anna Nagar University Campus Drive',
        'Annual inter-collegiate community camp welcoming first-time and returning voluntary donors.',
        addDays(24), '09:30', '16:00',
        'Anna Nagar Science Pavilion', '2nd Avenue West, Anna Nagar, Chennai', 'Chennai',
        100, 'All Blood Groups', 'camps@redribboncivic.org · +91 44 2441 8800',
        'Avoid strenuous exercise immediately before and after donation. Refreshments are provided at the rest lounge.',
        'APPROVED', addDays(-5) + ' 12:10:00'
      ).lastInsertRowid
    );
    const camp4 = Number(
      insertCamp.run(
        org2,
        'Banjara Hills Weekend Blood Drive',
        'Focused weekend camp proposed in coordination with local resident welfare associations.',
        addDays(32), '10:00', '16:30',
        'Banjara Civic Center Hall B', 'Road No 10, Banjara Hills, Hyderabad', 'Hyderabad',
        50, 'B+,B-,O+', 'drive@metrolifeline.org · +91 80 4120 5590',
        'Standard medical intake forms will be filled at the venue.',
        'PENDING_APPROVAL', null
      ).lastInsertRowid
    );
    const campPast1 = Number(
      insertCamp.run(
        org1,
        'Marina Winter Voluntary Drive',
        'Completed community blood drive that supplied regional pediatric and surgical wards.',
        addDays(-35), '09:00', '15:00',
        'Mylapore Civic Center', 'Luz Church Road, Mylapore, Chennai', 'Chennai',
        50, 'All Blood Groups', 'camps@redribboncivic.org · +91 44 2441 8800',
        'Thank you to all participating voluntary donors.',
        'COMPLETED', addDays(-50) + ' 09:00:00'
      ).lastInsertRowid
    );
    const campPast2 = Number(
      insertCamp.run(
        org2,
        'Koramangala Civic Blood Drive',
        'Completed neighborhood camp operated by Metro Lifeline Blood Bank.',
        addDays(-68), '08:30', '14:30',
        'Koramangala Club Annex', '80 Feet Road, Koramangala, Bengaluru', 'Bengaluru',
        40, 'O+,A+,B+,AB+', 'drive@metrolifeline.org · +91 80 4120 5590',
        'Post-donation recovery lounge staffed by licensed nurses.',
        'COMPLETED', addDays(-80) + ' 11:00:00'
      ).lastInsertRowid
    );
    const campPast3 = Number(
      insertCamp.run(
        org1,
        'Velachery Autumn Community Camp',
        'Completed seasonal blood donation camp.',
        addDays(-98), '09:00', '15:00',
        'Velachery Rotary Hall', 'Taramani Link Road, Velachery, Chennai', 'Chennai',
        55, 'All Blood Groups', 'camps@redribboncivic.org · +91 44 2441 8800',
        'Completed with full medical screening compliance.',
        'COMPLETED', addDays(-115) + ' 10:00:00'
      ).lastInsertRowid
    );

    const insertReg = db.prepare(
      `INSERT INTO camp_registrations (camp_id, donor_id, registration_code, status, attendance_marked, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertRec = db.prepare(
      `INSERT INTO donation_records (registration_id, camp_id, donor_id, recorded_by_user_id, donation_date, screening_outcome, completion_status, medical_notes)
       VALUES (?, ?, ?, ?, ?, ?, 'COMPLETED', ?)`
    );

    // Upcoming registrations
    insertReg.run(camp1, donorIds[0], 'DC-2026-A10101', 'APPROVED', 0, addDays(-3) + ' 09:20:00');
    insertReg.run(camp1, donorIds[2], 'DC-2026-A10102', 'APPROVED', 0, addDays(-2) + ' 11:40:00');
    insertReg.run(camp1, donorIds[6], 'DC-2026-A10103', 'PENDING', 0, addDays(-1) + ' 14:10:00');
    insertReg.run(camp2, donorIds[1], 'DC-2026-B20101', 'APPROVED', 0, addDays(-2) + ' 16:00:00');
    insertReg.run(camp2, donorIds[4], 'DC-2026-B20102', 'PENDING', 0, addDays(-1) + ' 10:30:00');
    insertReg.run(camp3, donorIds[0], 'DC-2026-C30101', 'PENDING', 0, addDays(-1) + ' 08:50:00');

    // Past completed donations (for real analytics!)
    const r1 = Number(insertReg.run(campPast1, donorIds[0], 'DC-2026-P10101', 'COMPLETED', 1, addDays(-42) + ' 09:00:00').lastInsertRowid);
    const r2 = Number(insertReg.run(campPast1, donorIds[2], 'DC-2026-P10102', 'COMPLETED', 1, addDays(-41) + ' 10:00:00').lastInsertRowid);
    const r3 = Number(insertReg.run(campPast1, donorIds[6], 'DC-2026-P10103', 'COMPLETED', 1, addDays(-40) + ' 11:00:00').lastInsertRowid);
    const r4 = Number(insertReg.run(campPast2, donorIds[1], 'DC-2026-P20101', 'COMPLETED', 1, addDays(-75) + ' 09:30:00').lastInsertRowid);
    const r5 = Number(insertReg.run(campPast2, donorIds[4], 'DC-2026-P20102', 'COMPLETED', 1, addDays(-74) + ' 14:00:00').lastInsertRowid);
    const r6 = Number(insertReg.run(campPast3, donorIds[0], 'DC-2026-P30101', 'COMPLETED', 1, addDays(-105) + ' 10:00:00').lastInsertRowid);
    const r7 = Number(insertReg.run(campPast3, donorIds[5], 'DC-2026-P30102', 'COMPLETED', 1, addDays(-104) + ' 11:00:00').lastInsertRowid);
    const r8 = Number(insertReg.run(campPast3, donorIds[3], 'DC-2026-P30103', 'COMPLETED', 1, addDays(-102) + ' 13:00:00').lastInsertRowid);

    insertRec.run(r1, campPast1, donorIds[0], org1, addDays(-35), 'Cleared by on-site medical officer', 'Voluntary whole-blood donation recorded.');
    insertRec.run(r2, campPast1, donorIds[2], org1, addDays(-35), 'Cleared by on-site medical officer', 'Standard post-donation observation complete.');
    insertRec.run(r3, campPast1, donorIds[6], org1, addDays(-35), 'Cleared by on-site medical officer', 'Completed without incident.');
    insertRec.run(r4, campPast2, donorIds[1], org2, addDays(-68), 'Cleared by licensed physician', 'Routine intake and donation completed.');
    insertRec.run(r5, campPast2, donorIds[4], org2, addDays(-68), 'Cleared by licensed physician', 'Completed without incident.');
    insertRec.run(r6, campPast3, donorIds[0], org1, addDays(-98), 'Cleared by on-site medical officer', 'Completed voluntary donation.');
    insertRec.run(r7, campPast3, donorIds[5], org1, addDays(-98), 'Cleared by on-site medical officer', 'Completed voluntary donation.');
    insertRec.run(r8, campPast3, donorIds[3], org1, addDays(-98), 'Cleared by on-site medical officer', 'Completed voluntary donation.');

    // Emergency requests
    const insertEmg = db.prepare(
      `INSERT INTO emergency_blood_requests (created_by_user_id, organization_name, required_blood_group, units_needed, city, required_date, urgency, status, contact_instructions, clinical_reference, verified_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const emg1 = Number(
      insertEmg.run(
        org1, 'Metro General Hospital Blood Bank', 'O-', 3, 'Chennai', addDays(2), 'CRITICAL', 'APPROVED',
        'Volunteer through DonorCircle to alert the hospital coordinator. Desk coordination line: +91 44 2880 1910 (Ext 204).',
        'MGH-EMG-2026-412', addDays(-1) + ' 08:30:00'
      ).lastInsertRowid
    );
    insertEmg.run(
      org2, 'City Care Trauma Blood Center', 'B-', 2, 'Bengaluru', addDays(4), 'HIGH', 'APPROVED',
      'Submit voluntary availability on the platform. Authorized staff will confirm timing via verified hospital channels.',
      'CCT-EMG-2026-188', addDays(-1) + ' 11:00:00'
    );
    insertEmg.run(
      org1, 'Southern Railway Central Hospital', 'A-', 2, 'Chennai', addDays(3), 'HIGH', 'PENDING_VERIFICATION',
      'Pending coordinator verification of clinical requisition reference.',
      'SRCH-EMG-2026-091', null
    );

    db.prepare(
      `INSERT INTO emergency_responses (request_id, donor_id, availability_note, status)
       VALUES (?, ?, ?, 'VOLUNTEERED')`
    ).run(emg1, donorIds[3], 'Available tomorrow morning; please confirm intake time via platform.');

    // Sample open complaint
    db.prepare(
      `INSERT INTO complaints (submitted_by_user_id, reporter_name, reporter_email, category, subject, description, status)
       VALUES (?, ?, ?, ?, ?, ?, 'OPEN')`
    ).run(
      donorIds[1], 'Arjun Nair', 'arjun.n@community.org', 'Camp Scheduling',
      'Clarification on parking access at Indiranagar camp',
      'Could the organizer add parking entrance details to the donor instructions for the upcoming morning camp?'
    );

    // Seed initial activity history
    const insertAct = db.prepare(
      `INSERT INTO activity_history (user_id, actor_role, actor_name, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAct.run(org1, 'ORGANIZER', 'Red Ribbon Civic Trust', 'CAMP_CREATED', 'CAMP', camp1, 'Submitted Adyar Civic Hall Voluntary Blood Drive for approval.', addDays(-14) + ' 10:00:00');
    insertAct.run(null, 'ADMIN', 'System Initialization', 'ORGANIZER_APPROVED', 'ORGANIZER', org1, 'Approved Red Ribbon Civic Trust license TN-NGO-2024-0842.', addDays(-138) + ' 11:00:00');
    insertAct.run(org2, 'ORGANIZER', 'Metro Lifeline Blood Bank', 'CAMP_CREATED', 'CAMP', camp4, 'Submitted Banjara Hills Weekend Blood Drive for review.', addDays(-2) + ' 14:30:00');
    insertAct.run(org3, 'ORGANIZER', 'St. Jude Blood Foundation', 'ORGANIZER_REGISTERED', 'ORGANIZER', org3, 'New organizer application awaiting Admin verification.', addDays(-4) + ' 14:15:00');
    insertAct.run(org1, 'ORGANIZER', 'Red Ribbon Civic Trust', 'EMERGENCY_SUBMITTED', 'EMERGENCY', emg1, 'Verified O- urgent request logged for Metro General Hospital.', addDays(-1) + ' 08:15:00');

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
