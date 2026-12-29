import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {
  getDb,
  runInTransaction,
  isAdminSetupRequired,
  logActivity,
  pushNotification,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  createSession,
  revokeSession,
  revokeUserSessions,
  resolveUserFromRequest,
  requireAuth,
  requireRole,
  BLOOD_GROUPS,
  isValidEmail,
  isValidMobile,
  isStrongPassword,
  isValidDateStr,
  isValidTimeStr,
  todayDateStr,
  cleanText,
  generateRegistrationCode,
  type AuthedRequest,
} from './server/security.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Minimal security headers compatible with embedded preview iframe
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Initialize DB at startup
getDb();

// Helper to map camp row cleanly
function mapCampRow(row: Record<string, unknown>) {
  const maxCapacity = Number(row.max_capacity);
  const registeredCount = Number(row.registered_count ?? 0);
  return {
    id: Number(row.id),
    organizerId: Number(row.organizer_id),
    organizerName: String(row.organization_name ?? row.organizer_name ?? 'Verified Organizer'),
    organizerType: row.organization_type ? String(row.organization_type) : undefined,
    title: String(row.title),
    description: String(row.description),
    campDate: String(row.camp_date),
    startTime: String(row.start_time).slice(0, 5),
    endTime: String(row.end_time).slice(0, 5),
    venueName: String(row.venue_name),
    fullAddress: String(row.full_address),
    city: String(row.city),
    maxCapacity,
    registeredCount,
    availableSlots: Math.max(0, maxCapacity - registeredCount),
    requiredBloodGroups: row.required_blood_groups ? String(row.required_blood_groups) : null,
    contactInfo: String(row.contact_info),
    donorInstructions: row.donor_instructions ? String(row.donor_instructions) : null,
    status: String(row.status),
    reviewReason: row.review_reason ? String(row.review_reason) : null,
    myRegistrationId: row.my_registration_id != null ? Number(row.my_registration_id) : null,
    myRegistrationStatus: row.my_registration_status ? String(row.my_registration_status) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapEmergencyRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    organizationName: String(row.organization_name),
    requiredBloodGroup: String(row.required_blood_group),
    unitsNeeded: Number(row.units_needed),
    city: String(row.city),
    requiredDate: String(row.required_date),
    urgency: String(row.urgency),
    status: String(row.status),
    contactInstructions: String(row.contact_instructions),
    clinicalReference: row.clinical_reference ? String(row.clinical_reference) : null,
    reviewNotes: row.review_notes ? String(row.review_notes) : null,
    responseCount: Number(row.response_count ?? 0),
    myResponseStatus: row.my_response_status ? String(row.my_response_status) : null,
    createdAt: String(row.created_at),
  };
}

function mapRegistrationRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    campId: Number(row.camp_id),
    campTitle: String(row.camp_title),
    campDate: String(row.camp_date),
    startTime: String(row.start_time).slice(0, 5),
    endTime: String(row.end_time).slice(0, 5),
    venueName: String(row.venue_name),
    city: String(row.camp_city),
    organizerName: String(row.organization_name ?? 'Organizer'),
    donorId: Number(row.donor_id),
    donorName: String(row.donor_name),
    donorBloodGroup: String(row.donor_blood_group ?? '—'),
    donorCity: String(row.donor_city ?? '—'),
    registrationCode: String(row.registration_code),
    status: String(row.status),
    attendanceMarked: Boolean(row.attendance_marked),
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    donorNotes: row.donor_notes ? String(row.donor_notes) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

// ============================================================================
// 1. AUTHENTICATION & ONE-TIME ADMIN SETUP
// ============================================================================

app.get('/api/auth/status', (req, res) => {
  const resolved = resolveUserFromRequest(req);
  res.json({
    adminSetupRequired: isAdminSetupRequired(),
    user: resolved?.user ?? null,
  });
});

app.post('/api/auth/admin/setup', (req, res) => {
  if (process.env.ADMIN_PASSWORD?.trim()) {
    res.status(403).json({ error: 'Administrator account is managed by server configuration.' });
    return;
  }

  const fullName = cleanText(req.body?.fullName, 120) || 'Platform Administrator';
  const email = cleanText(req.body?.email, 190).toLowerCase();
  const mobileNumber = cleanText(req.body?.mobileNumber, 20) || '9000000000';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Enter a valid administrator email address.' });
    return;
  }
  if (!isStrongPassword(password)) {
    res.status(400).json({ error: 'Password must be at least 8 characters and include letters and numbers.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password and confirm password do not match.' });
    return;
  }

  try {
    const result = runInTransaction(() => {
      const db = getDb();
      const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`).get();
      if (existingAdmin) {
        return { error: 'The single administrator account has already been configured.', status: 409 as const };
      }
      const dupEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (dupEmail) {
        return { error: 'That email address is already registered.', status: 409 as const };
      }
      const dupMobile = db.prepare(`SELECT id FROM users WHERE mobile_number = ?`).get(mobileNumber);
      if (dupMobile) {
        return { error: 'That mobile number is already registered.', status: 409 as const };
      }

      const insert = db.prepare(
        `INSERT INTO users (full_name, email, mobile_number, password_hash, role, account_status, privacy_consent, last_login_at)
         VALUES (?, ?, ?, ?, 'ADMIN', 'ACTIVE', 1, datetime('now'))`
      ).run(fullName, email, mobileNumber, hashPassword(password));

      const userId = Number(insert.lastInsertRowid);
      logActivity(userId, 'ADMIN', fullName, 'ADMIN_INITIALIZED', 'USER', userId, 'Single administrator account claimed securely.');
      const session = createSession(userId);

      return {
        status: 201 as const,
        token: session.token,
        user: {
          id: userId,
          fullName,
          email,
          mobileNumber,
          role: 'ADMIN' as const,
          accountStatus: 'ACTIVE',
        },
      };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ token: result.token, user: result.user });
  } catch (err) {
    console.error('Admin setup error:', err);
    res.status(500).json({ error: 'Unable to initialize administrator account.' });
  }
});

app.post('/api/auth/register/donor', (req, res) => {
  const fullName = cleanText(req.body?.fullName, 150);
  const email = cleanText(req.body?.email, 190).toLowerCase();
  const mobileNumber = cleanText(req.body?.mobileNumber, 20);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const dateOfBirth = cleanText(req.body?.dateOfBirth, 10);
  const gender = cleanText(req.body?.gender, 32) || null;
  const bloodGroup = cleanText(req.body?.bloodGroup, 5);
  const city = cleanText(req.body?.city, 100);
  const area = cleanText(req.body?.area, 120);
  const address = cleanText(req.body?.address, 400) || null;
  const privacyConsent = Boolean(req.body?.privacyConsent);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!isValidMobile(mobileNumber)) {
    res.status(400).json({ error: 'Please enter a valid mobile number (10–15 digits).' });
    return;
  }
  if (!isStrongPassword(password)) {
    res.status(400).json({ error: 'Password must be at least 8 characters and include letters and numbers.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (!isValidDateStr(dateOfBirth)) {
    res.status(400).json({ error: 'Please enter a valid date of birth.' });
    return;
  }
  const ageYears = (Date.now() - new Date(`${dateOfBirth}T00:00:00Z`).getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  if (ageYears < 18 || ageYears > 75) {
    res.status(400).json({ error: 'Donors must be between 18 and 75 years of age to register.' });
    return;
  }
  if (!BLOOD_GROUPS.includes(bloodGroup as typeof BLOOD_GROUPS[number])) {
    res.status(400).json({ error: 'Please select a valid blood group.' });
    return;
  }
  if (city.length < 2 || area.length < 2) {
    res.status(400).json({ error: 'City and area are required.' });
    return;
  }
  if (!privacyConsent) {
    res.status(400).json({ error: 'You must consent to the privacy policy to register.' });
    return;
  }

  try {
    const db = getDb();
    if (db.prepare(`SELECT id FROM users WHERE email = ?`).get(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (db.prepare(`SELECT id FROM users WHERE mobile_number = ?`).get(mobileNumber)) {
      res.status(409).json({ error: 'An account with this mobile number already exists.' });
      return;
    }

    const created = runInTransaction(() => {
      const userInsert = db.prepare(
        `INSERT INTO users (full_name, email, mobile_number, password_hash, role, account_status, privacy_consent, last_login_at)
         VALUES (?, ?, ?, ?, 'DONOR', 'ACTIVE', 1, datetime('now'))`
      ).run(fullName, email, mobileNumber, hashPassword(password));
      const userId = Number(userInsert.lastInsertRowid);

      db.prepare(
        `INSERT INTO donor_profiles (user_id, date_of_birth, gender, blood_group, city, area, address)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(userId, dateOfBirth, gender, bloodGroup, city, area, address);

      logActivity(userId, 'DONOR', fullName, 'DONOR_REGISTERED', 'USER', userId, `Registered donor in ${city} (${bloodGroup}).`);
      const session = createSession(userId);
      return { userId, token: session.token };
    });

    res.status(201).json({
      token: created.token,
      user: {
        id: created.userId,
        fullName,
        email,
        mobileNumber,
        role: 'DONOR',
        accountStatus: 'ACTIVE',
      },
    });
  } catch (err) {
    console.error('Donor registration error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/register/organizer', (req, res) => {
  const organizationName = cleanText(req.body?.organizationName, 180);
  const contactPerson = cleanText(req.body?.contactPerson, 150);
  const email = cleanText(req.body?.email, 190).toLowerCase();
  const mobileNumber = cleanText(req.body?.mobileNumber, 20);
  const organizationType = cleanText(req.body?.organizationType, 80);
  const licenseReference = cleanText(req.body?.licenseReference, 120) || null;
  const city = cleanText(req.body?.city, 100);
  const address = cleanText(req.body?.address, 400);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (organizationName.length < 2 || contactPerson.length < 2) {
    res.status(400).json({ error: 'Organization name and contact person are required.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid organization email address.' });
    return;
  }
  if (!isValidMobile(mobileNumber)) {
    res.status(400).json({ error: 'Please enter a valid mobile number.' });
    return;
  }
  if (!organizationType) {
    res.status(400).json({ error: 'Please select an organization type.' });
    return;
  }
  if (city.length < 2 || address.length < 5) {
    res.status(400).json({ error: 'City and full address are required.' });
    return;
  }
  if (!isStrongPassword(password)) {
    res.status(400).json({ error: 'Password must be at least 8 characters and include letters and numbers.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  try {
    const db = getDb();
    if (db.prepare(`SELECT id FROM users WHERE email = ?`).get(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (db.prepare(`SELECT id FROM users WHERE mobile_number = ?`).get(mobileNumber)) {
      res.status(409).json({ error: 'An account with this mobile number already exists.' });
      return;
    }

    runInTransaction(() => {
      const userInsert = db.prepare(
        `INSERT INTO users (full_name, email, mobile_number, password_hash, role, account_status, privacy_consent)
         VALUES (?, ?, ?, ?, 'ORGANIZER', 'PENDING', 1)`
      ).run(contactPerson, email, mobileNumber, hashPassword(password));
      const userId = Number(userInsert.lastInsertRowid);

      db.prepare(
        `INSERT INTO organizer_profiles (user_id, organization_name, contact_person, organization_type, license_reference, city, address, verification_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`
      ).run(userId, organizationName, contactPerson, organizationType, licenseReference, city, address);

      logActivity(userId, 'ORGANIZER', organizationName, 'ORGANIZER_REGISTERED', 'ORGANIZER', userId, `Pending verification for ${organizationName} (${city}).`);
    });

    res.status(201).json({
      message: 'Application submitted successfully. Your organizer account is pending Administrator approval before you can sign in.',
    });
  } catch (err) {
    console.error('Organizer registration error:', err);
    res.status(500).json({ error: 'Unable to submit organizer application.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = cleanText(req.body?.email, 190).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const expectedRole = cleanText(req.body?.expectedRole, 20).toUpperCase();

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.mobile_number, u.password_hash, u.role, u.account_status, u.rejection_reason,
              op.verification_status AS organizer_status,
              op.organization_name AS organization_name
       FROM users u
       LEFT JOIN organizer_profiles op ON op.user_id = u.id
       WHERE u.email = ?`
    )
    .get(email) as Record<string, unknown> | undefined;

  if (!row || !verifyPassword(password, String(row.password_hash))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const role = String(row.role);
  if (expectedRole && ['DONOR', 'ORGANIZER', 'ADMIN'].includes(expectedRole) && role !== expectedRole) {
    res.status(403).json({
      error: `This account is registered under the ${role.toLowerCase()} role. Please switch to the ${role.toLowerCase()} sign-in tab.`,
    });
    return;
  }

  const accountStatus = String(row.account_status);
  if (accountStatus === 'PENDING' || (role === 'ORGANIZER' && row.organizer_status === 'PENDING')) {
    res.status(403).json({
      error: 'Your organizer application is still pending Administrator approval.',
    });
    return;
  }
  if (accountStatus === 'REJECTED' || (role === 'ORGANIZER' && row.organizer_status === 'REJECTED')) {
    const reason = row.rejection_reason ? ` Reason: ${String(row.rejection_reason)}` : '';
    res.status(403).json({ error: `Your account application was not approved.${reason}` });
    return;
  }
  if (accountStatus === 'SUSPENDED' || (role === 'ORGANIZER' && row.organizer_status === 'SUSPENDED')) {
    res.status(403).json({ error: 'Your account has been suspended. Please contact platform support.' });
    return;
  }
  if (accountStatus !== 'ACTIVE') {
    res.status(403).json({ error: 'Your account is currently inactive. Please contact platform support.' });
    return;
  }

  const userId = Number(row.id);
  db.prepare(`UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(userId);
  const actorName = row.organization_name ? String(row.organization_name) : String(row.full_name);
  logActivity(userId, role, actorName, 'USER_LOGIN', 'USER', userId, 'Signed in successfully.');
  const session = createSession(userId);

  res.json({
    token: session.token,
    user: {
      id: userId,
      fullName: String(row.full_name),
      email: String(row.email),
      mobileNumber: String(row.mobile_number),
      role,
      accountStatus,
      organizerStatus: row.organizer_status ? String(row.organizer_status) : null,
      organizationName: row.organization_name ? String(row.organization_name) : null,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    revokeSession(req.sessionTokenHash);
  }
  if (req.user) {
    logActivity(req.user.id, req.user.role, req.user.organizationName || req.user.fullName, 'USER_LOGOUT', 'USER', req.user.id, 'Signed out.');
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.put('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!currentPassword || !isStrongPassword(newPassword)) {
    res.status(400).json({ error: 'New password must be at least 8 characters and include letters and numbers.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }

  const db = getDb();
  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    req.user!.id
  );
  logActivity(req.user!.id, req.user!.role, req.user!.fullName, 'PASSWORD_CHANGED', 'USER', req.user!.id, 'Account password updated.');
  res.json({ message: 'Password updated successfully.' });
});

// ============================================================================
// 2. PUBLIC ENDPOINTS (NO PRIVATE DONOR PII EXPOSED)
// ============================================================================

app.get('/api/public/stats', (_req, res) => {
  const db = getDb();
  const today = todayDateStr();
  const verifiedDonors = (db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'DONOR' AND account_status = 'ACTIVE'`).get() as { cnt: number }).cnt;
  const approvedOrganizers = (db.prepare(`SELECT COUNT(*) AS cnt FROM organizer_profiles WHERE verification_status = 'APPROVED'`).get() as { cnt: number }).cnt;
  const upcomingCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE status = 'APPROVED' AND camp_date >= ?`).get(today) as { cnt: number }).cnt;
  const completedDonations = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_records WHERE completion_status = 'COMPLETED'`).get() as { cnt: number }).cnt;
  const activeEmergencies = (db.prepare(`SELECT COUNT(*) AS cnt FROM emergency_blood_requests WHERE status = 'APPROVED'`).get() as { cnt: number }).cnt;
  res.json({ verifiedDonors, approvedOrganizers, upcomingCamps, completedDonations, activeEmergencies });
});

app.get('/api/public/camps', (req, res) => {
  const db = getDb();
  const search = cleanText(req.query.search, 120);
  const city = cleanText(req.query.city, 100);
  const date = cleanText(req.query.date, 10);
  const status = cleanText(req.query.status, 30).toUpperCase();
  const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
  const pageSize = Math.min(24, Math.max(1, Number.parseInt(String(req.query.pageSize ?? '6'), 10) || 6));

  const where: string[] = [`c.status IN ('APPROVED', 'COMPLETED')`];
  const params: Array<string | number> = [];

  if (status === 'APPROVED' || status === 'COMPLETED') {
    where.push(`c.status = ?`);
    params.push(status);
  }
  if (city) {
    where.push(`LOWER(c.city) = LOWER(?)`);
    params.push(city);
  }
  if (date && isValidDateStr(date)) {
    where.push(`c.camp_date = ?`);
    params.push(date);
  }
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    where.push(`(LOWER(c.title) LIKE ? OR LOWER(c.venue_name) LIKE ? OR LOWER(c.city) LIKE ? OR LOWER(op.organization_name) LIKE ?)`);
    params.push(like, like, like, like);
  }

  const whereSql = where.join(' AND ');
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM donation_camps c
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       WHERE ${whereSql}`
    )
    .get(...params) as { cnt: number };

  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(
      `SELECT c.*, op.organization_name, op.organization_type,
              (SELECT COUNT(*) FROM camp_registrations r
               WHERE r.camp_id = c.id AND r.status IN ('PENDING', 'APPROVED', 'COMPLETED')) AS registered_count
       FROM donation_camps c
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       WHERE ${whereSql}
       ORDER BY CASE WHEN c.status = 'APPROVED' THEN 0 ELSE 1 END, c.camp_date ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset) as Array<Record<string, unknown>>;

  const cities = (
    db
      .prepare(`SELECT DISTINCT city FROM donation_camps WHERE status IN ('APPROVED', 'COMPLETED') ORDER BY city ASC`)
      .all() as Array<{ city: string }>
  ).map((c) => c.city);

  const total = Number(totalRow.cnt);
  res.json({
    items: rows.map(mapCampRow),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    cities,
  });
});

app.get('/api/public/camps/:id', (req, res) => {
  const campId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(campId) || campId <= 0) {
    res.status(400).json({ error: 'Invalid camp ID.' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.*, op.organization_name, op.organization_type,
              (SELECT COUNT(*) FROM camp_registrations r
               WHERE r.camp_id = c.id AND r.status IN ('PENDING', 'APPROVED', 'COMPLETED')) AS registered_count
       FROM donation_camps c
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       WHERE c.id = ? AND c.status IN ('APPROVED', 'COMPLETED')`
    )
    .get(campId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Donation camp not found.' });
    return;
  }
  res.json(mapCampRow(row));
});

app.get('/api/public/emergency-requests', (req, res) => {
  const db = getDb();
  const bloodGroup = cleanText(req.query.bloodGroup, 5);
  const city = cleanText(req.query.city, 100);

  const where: string[] = [`e.status IN ('APPROVED', 'FULFILLED')`];
  const params: Array<string> = [];
  if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup as typeof BLOOD_GROUPS[number])) {
    where.push(`e.required_blood_group = ?`);
    params.push(bloodGroup);
  }
  if (city) {
    where.push(`LOWER(e.city) = LOWER(?)`);
    params.push(city);
  }

  const rows = db
    .prepare(
      `SELECT e.id, e.organization_name, e.required_blood_group, e.units_needed, e.city,
              e.required_date, e.urgency, e.status, e.contact_instructions, e.clinical_reference,
              e.review_notes, e.created_at,
              (SELECT COUNT(*) FROM emergency_responses er WHERE er.request_id = e.id AND er.status != 'WITHDRAWN') AS response_count
       FROM emergency_blood_requests e
       WHERE ${where.join(' AND ')}
       ORDER BY CASE e.status WHEN 'APPROVED' THEN 0 ELSE 1 END,
                CASE e.urgency WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END,
                e.required_date ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(mapEmergencyRow) });
});

app.post('/api/public/complaints', (req, res) => {
  const reporterName = cleanText(req.body?.name, 150);
  const reporterEmail = cleanText(req.body?.email, 190).toLowerCase();
  const category = cleanText(req.body?.category, 80) || 'General Inquiry';
  const subject = cleanText(req.body?.subject, 180);
  const description = cleanText(req.body?.description, 2000);

  if (reporterName.length < 2) {
    res.status(400).json({ error: 'Please provide your name.' });
    return;
  }
  if (!isValidEmail(reporterEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (subject.length < 4 || description.length < 10) {
    res.status(400).json({ error: 'Please enter a subject and a detailed message (at least 10 characters).' });
    return;
  }

  const resolved = resolveUserFromRequest(req);
  const db = getDb();
  const insert = db.prepare(
    `INSERT INTO complaints (submitted_by_user_id, reporter_name, reporter_email, category, subject, description, status)
     VALUES (?, ?, ?, ?, ?, ?, 'OPEN')`
  ).run(resolved?.user.id ?? null, reporterName, reporterEmail, category, subject, description);

  const id = Number(insert.lastInsertRowid);
  logActivity(resolved?.user.id ?? null, resolved?.user.role ?? 'PUBLIC', reporterName, 'COMPLAINT_SUBMITTED', 'COMPLAINT', id, subject);
  res.status(201).json({ id, message: 'Thank you. Your inquiry has been logged for Administrator review.' });
});

// ============================================================================
// 3. NOTIFICATIONS (AUTHENTICATED, USER-SCOPED)
// ============================================================================

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, type, title, message, reference_type, reference_id, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 60`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const unreadRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0`)
    .get(req.user!.id) as { cnt: number };

  res.json({
    unreadCount: Number(unreadRow.cnt),
    items: rows.map((r) => ({
      id: Number(r.id),
      type: String(r.type),
      title: String(r.title),
      message: String(r.message),
      referenceType: r.reference_type ? String(r.reference_type) : null,
      referenceId: r.reference_id != null ? Number(r.reference_id) : null,
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    })),
  });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const db = getDb();
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  res.json({ ok: true });
});

app.patch('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`).run(req.user!.id);
  res.json({ ok: true });
});

// ============================================================================
// 4. DONOR DASHBOARD ENDPOINTS
// ============================================================================

app.get('/api/donor/overview', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const donorId = req.user!.id;
  const today = todayDateStr();

  const profile = db
    .prepare(
      `SELECT u.full_name, u.email, u.mobile_number, d.date_of_birth, d.gender, d.blood_group,
              d.city, d.area, d.address, d.emergency_alerts_enabled, d.camp_reminders_enabled
       FROM users u
       JOIN donor_profiles d ON d.user_id = u.id
       WHERE u.id = ?`
    )
    .get(donorId) as Record<string, unknown> | undefined;

  const completenessFields = [
    profile?.full_name,
    profile?.mobile_number,
    profile?.date_of_birth,
    profile?.gender,
    profile?.blood_group,
    profile?.city,
    profile?.area,
    profile?.address,
  ];
  const filled = completenessFields.filter((v) => v != null && String(v).trim().length > 0).length;
  const profileCompletion = Math.round((filled / completenessFields.length) * 100);

  const upcomingCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE status = 'APPROVED' AND camp_date >= ?`).get(today) as { cnt: number }).cnt;
  const myRegistrations = (db.prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations WHERE donor_id = ? AND status != 'CANCELLED'`).get(donorId) as { cnt: number }).cnt;
  const pendingRegistrations = (db.prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations WHERE donor_id = ? AND status = 'PENDING'`).get(donorId) as { cnt: number }).cnt;
  const completedDonations = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_records WHERE donor_id = ? AND completion_status = 'COMPLETED'`).get(donorId) as { cnt: number }).cnt;
  const activeEmergencies = (db.prepare(`SELECT COUNT(*) AS cnt FROM emergency_blood_requests WHERE status = 'APPROVED'`).get() as { cnt: number }).cnt;

  const recentNotifications = db
    .prepare(`SELECT id, type, title, message, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
    .all(donorId) as Array<Record<string, unknown>>;

  const upcomingRegisteredCamps = db
    .prepare(
      `SELECT r.id, r.registration_code, r.status, c.id AS camp_id, c.title AS camp_title, c.camp_date,
              c.start_time, c.end_time, c.venue_name, c.city AS camp_city, op.organization_name,
              r.donor_id, u.full_name AS donor_name, dp.blood_group AS donor_blood_group, dp.city AS donor_city,
              r.attendance_marked, r.rejection_reason, r.donor_notes, r.created_at, r.updated_at
       FROM camp_registrations r
       JOIN donation_camps c ON c.id = r.camp_id
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       JOIN users u ON u.id = r.donor_id
       JOIN donor_profiles dp ON dp.user_id = r.donor_id
       WHERE r.donor_id = ? AND r.status IN ('PENDING', 'APPROVED')
       ORDER BY c.camp_date ASC LIMIT 4`
    )
    .all(donorId) as Array<Record<string, unknown>>;

  res.json({
    profileCompletion,
    bloodGroup: profile?.blood_group ?? '',
    city: profile?.city ?? '',
    upcomingCamps,
    myRegistrations,
    pendingRegistrations,
    completedDonations,
    activeEmergencies,
    recentNotifications: recentNotifications.map((n) => ({
      id: Number(n.id),
      type: String(n.type),
      title: String(n.title),
      message: String(n.message),
      isRead: Boolean(n.is_read),
      createdAt: String(n.created_at),
    })),
    upcomingRegisteredCamps: upcomingRegisteredCamps.map(mapRegistrationRow),
  });
});

app.get('/api/donor/profile', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.full_name, u.email, u.mobile_number, u.created_at,
              d.date_of_birth, d.gender, d.blood_group, d.city, d.area, d.address,
              d.emergency_alerts_enabled, d.camp_reminders_enabled, d.hide_profile_from_non_camp_organizers
       FROM users u
       JOIN donor_profiles d ON d.user_id = u.id
       WHERE u.id = ?`
    )
    .get(req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Donor profile not found.' });
    return;
  }
  res.json({
    fullName: String(row.full_name),
    email: String(row.email),
    mobileNumber: String(row.mobile_number),
    dateOfBirth: String(row.date_of_birth),
    gender: row.gender ? String(row.gender) : '',
    bloodGroup: String(row.blood_group),
    city: String(row.city),
    area: String(row.area),
    address: row.address ? String(row.address) : '',
    emergencyAlertsEnabled: Boolean(row.emergency_alerts_enabled),
    campRemindersEnabled: Boolean(row.camp_reminders_enabled),
    hideProfileFromNonCampOrganizers: Boolean(row.hide_profile_from_non_camp_organizers),
    memberSince: String(row.created_at),
  });
});

app.put('/api/donor/profile', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const fullName = cleanText(req.body?.fullName, 150);
  const gender = cleanText(req.body?.gender, 32) || null;
  const bloodGroup = cleanText(req.body?.bloodGroup, 5);
  const city = cleanText(req.body?.city, 100);
  const area = cleanText(req.body?.area, 120);
  const address = cleanText(req.body?.address, 400) || null;
  const emergencyAlertsEnabled = req.body?.emergencyAlertsEnabled ? 1 : 0;
  const campRemindersEnabled = req.body?.campRemindersEnabled ? 1 : 0;
  const hideProfileFromNonCampOrganizers = req.body?.hideProfileFromNonCampOrganizers === false ? 0 : 1;

  if (fullName.length < 2 || city.length < 2 || area.length < 2) {
    res.status(400).json({ error: 'Full name, city, and area are required.' });
    return;
  }
  if (!BLOOD_GROUPS.includes(bloodGroup as typeof BLOOD_GROUPS[number])) {
    res.status(400).json({ error: 'Select a valid blood group.' });
    return;
  }

  const db = getDb();
  runInTransaction(() => {
    db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(fullName, req.user!.id);
    db.prepare(
      `UPDATE donor_profiles
       SET gender = ?, blood_group = ?, city = ?, area = ?, address = ?,
           emergency_alerts_enabled = ?, camp_reminders_enabled = ?,
           hide_profile_from_non_camp_organizers = ?, updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(gender, bloodGroup, city, area, address, emergencyAlertsEnabled, campRemindersEnabled, hideProfileFromNonCampOrganizers, req.user!.id);
  });
  logActivity(req.user!.id, 'DONOR', fullName, 'PROFILE_UPDATED', 'USER', req.user!.id, `Updated donor profile (${city}, ${bloodGroup}).`);
  res.json({ message: 'Profile and privacy preferences updated.' });
});

app.get('/api/donor/camps', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const donorId = req.user!.id;
  const search = cleanText(req.query.search, 120);
  const city = cleanText(req.query.city, 100);
  const date = cleanText(req.query.date, 10);
  const status = cleanText(req.query.status, 30).toUpperCase();
  const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
  const pageSize = Math.min(24, Math.max(1, Number.parseInt(String(req.query.pageSize ?? '6'), 10) || 6));

  const where: string[] = [`c.status IN ('APPROVED', 'COMPLETED')`];
  const params: Array<string | number> = [];
  if (status === 'APPROVED' || status === 'COMPLETED') {
    where.push(`c.status = ?`);
    params.push(status);
  }
  if (city) {
    where.push(`LOWER(c.city) = LOWER(?)`);
    params.push(city);
  }
  if (date && isValidDateStr(date)) {
    where.push(`c.camp_date = ?`);
    params.push(date);
  }
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    where.push(`(LOWER(c.title) LIKE ? OR LOWER(c.venue_name) LIKE ? OR LOWER(c.city) LIKE ? OR LOWER(op.organization_name) LIKE ?)`);
    params.push(like, like, like, like);
  }

  const whereSql = where.join(' AND ');
  const total = Number(
    (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM donation_camps c JOIN organizer_profiles op ON op.user_id = c.organizer_id WHERE ${whereSql}`)
        .get(...params) as { cnt: number }
    ).cnt
  );
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT c.*, op.organization_name, op.organization_type,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id AND r.status IN ('PENDING', 'APPROVED', 'COMPLETED')) AS registered_count,
              my.id AS my_registration_id,
              my.status AS my_registration_status
       FROM donation_camps c
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       LEFT JOIN camp_registrations my ON my.camp_id = c.id AND my.donor_id = ?
       WHERE ${whereSql}
       ORDER BY CASE WHEN c.status = 'APPROVED' THEN 0 ELSE 1 END, c.camp_date ASC
       LIMIT ? OFFSET ?`
    )
    .all(donorId, ...params, pageSize, offset) as Array<Record<string, unknown>>;

  const cities = (
    db.prepare(`SELECT DISTINCT city FROM donation_camps WHERE status IN ('APPROVED', 'COMPLETED') ORDER BY city ASC`).all() as Array<{ city: string }>
  ).map((c) => c.city);

  res.json({
    items: rows.map(mapCampRow),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    cities,
  });
});

app.post('/api/donor/camps/:campId/register', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const campId = Number.parseInt(req.params.campId, 10);
  const donorNotes = cleanText(req.body?.notes, 500) || null;
  if (!Number.isFinite(campId) || campId <= 0) {
    res.status(400).json({ error: 'Invalid camp ID.' });
    return;
  }

  try {
    const result = runInTransaction(() => {
      const db = getDb();
      const donorId = req.user!.id;
      const camp = db
        .prepare(`SELECT id, organizer_id, title, camp_date, max_capacity, status FROM donation_camps WHERE id = ?`)
        .get(campId) as Record<string, unknown> | undefined;

      if (!camp || camp.status !== 'APPROVED') {
        return { error: 'This camp is not currently open for registration.', status: 400 as const };
      }
      if (String(camp.camp_date) < todayDateStr()) {
        return { error: 'Registration is closed because this camp date has already passed.', status: 400 as const };
      }

      const existing = db
        .prepare(`SELECT id, status FROM camp_registrations WHERE camp_id = ? AND donor_id = ?`)
        .get(campId, donorId) as { id: number; status: string } | undefined;

      if (existing && existing.status !== 'CANCELLED') {
        return { error: 'You have already registered for this donation camp.', status: 409 as const };
      }

      const activeCount = Number(
        (
          db
            .prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations WHERE camp_id = ? AND status IN ('PENDING', 'APPROVED', 'COMPLETED')`)
            .get(campId) as { cnt: number }
        ).cnt
      );
      if (activeCount >= Number(camp.max_capacity)) {
        return { error: 'This camp has reached its maximum donor capacity.', status: 409 as const };
      }

      const code = generateRegistrationCode();
      let registrationId: number;
      if (existing && existing.status === 'CANCELLED') {
        db.prepare(
          `UPDATE camp_registrations SET status = 'PENDING', registration_code = ?, donor_notes = ?, rejection_reason = NULL, attendance_marked = 0, updated_at = datetime('now') WHERE id = ?`
        ).run(code, donorNotes, existing.id);
        registrationId = existing.id;
      } else {
        const insert = db
          .prepare(
            `INSERT INTO camp_registrations (camp_id, donor_id, registration_code, status, donor_notes)
             VALUES (?, ?, ?, 'PENDING', ?)`
          )
          .run(campId, donorId, code, donorNotes);
        registrationId = Number(insert.lastInsertRowid);
      }

      pushNotification(
        donorId,
        'CAMP_REGISTRATION',
        'Camp Registration Submitted',
        `Your registration (${code}) for "${String(camp.title)}" on ${String(camp.camp_date)} is awaiting organizer approval.`,
        'CAMP',
        campId
      );
      pushNotification(
        Number(camp.organizer_id),
        'CAMP_REGISTRATION',
        'New Donor Registration',
        `A donor submitted registration ${code} for "${String(camp.title)}".`,
        'CAMP',
        campId
      );
      logActivity(donorId, 'DONOR', req.user!.fullName, 'CAMP_REGISTERED', 'REGISTRATION', registrationId, `Registered (${code}) for ${String(camp.title)}.`);

      return { status: 201 as const, registrationId, registrationCode: code };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({
      id: result.registrationId,
      registrationCode: result.registrationCode,
      message: 'Registration submitted. You will be notified when the organizer reviews it.',
    });
  } catch (err) {
    console.error('Camp register error:', err);
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

app.post('/api/donor/registrations/:id/cancel', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT r.id, r.donor_id, r.status, r.registration_code, c.title, c.camp_date, c.id AS camp_id
       FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id
       WHERE r.id = ? AND r.donor_id = ?`
    )
    .get(id, req.user!.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  if (!['PENDING', 'APPROVED'].includes(String(row.status))) {
    res.status(400).json({ error: 'Only pending or approved registrations can be cancelled.' });
    return;
  }
  if (String(row.camp_date) < todayDateStr()) {
    res.status(400).json({ error: 'Past camp registrations cannot be cancelled.' });
    return;
  }

  db.prepare(`UPDATE camp_registrations SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?`).run(id);
  pushNotification(
    req.user!.id,
    'CAMP_CANCELLED',
    'Registration Cancelled',
    `You cancelled registration ${String(row.registration_code)} for "${String(row.title)}".`,
    'CAMP',
    Number(row.camp_id)
  );
  logActivity(req.user!.id, 'DONOR', req.user!.fullName, 'REGISTRATION_CANCELLED', 'REGISTRATION', id, `Cancelled ${String(row.registration_code)}.`);
  res.json({ message: 'Registration cancelled.' });
});

app.get('/api/donor/registrations', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.*, c.title AS camp_title, c.camp_date, c.start_time, c.end_time, c.venue_name, c.city AS camp_city,
              op.organization_name, u.full_name AS donor_name, dp.blood_group AS donor_blood_group, dp.city AS donor_city
       FROM camp_registrations r
       JOIN donation_camps c ON c.id = r.camp_id
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       JOIN users u ON u.id = r.donor_id
       JOIN donor_profiles dp ON dp.user_id = r.donor_id
       WHERE r.donor_id = ?
       ORDER BY c.camp_date DESC, r.created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(mapRegistrationRow) });
});

app.get('/api/donor/history', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT dr.id, dr.registration_id, r.registration_code, dr.camp_id, c.title AS camp_title,
              c.venue_name, c.city, op.organization_name, dr.donation_date, dr.screening_outcome,
              dr.completion_status, dr.medical_notes
       FROM donation_records dr
       JOIN camp_registrations r ON r.id = dr.registration_id
       JOIN donation_camps c ON c.id = dr.camp_id
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       WHERE dr.donor_id = ?
       ORDER BY dr.donation_date DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      registrationId: Number(r.registration_id),
      registrationCode: String(r.registration_code),
      campId: Number(r.camp_id),
      campTitle: String(r.camp_title),
      venueName: String(r.venue_name),
      city: String(r.city),
      organizerName: String(r.organization_name),
      donationDate: String(r.donation_date),
      screeningOutcome: String(r.screening_outcome),
      completionStatus: String(r.completion_status),
      medicalNotes: r.medical_notes ? String(r.medical_notes) : null,
    })),
  });
});

app.get('/api/donor/emergency-requests', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM emergency_responses er WHERE er.request_id = e.id AND er.status != 'WITHDRAWN') AS response_count,
              my.status AS my_response_status
       FROM emergency_blood_requests e
       LEFT JOIN emergency_responses my ON my.request_id = e.id AND my.donor_id = ?
       WHERE e.status IN ('APPROVED', 'FULFILLED')
       ORDER BY CASE e.status WHEN 'APPROVED' THEN 0 ELSE 1 END,
                CASE e.urgency WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END,
                e.required_date ASC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(mapEmergencyRow) });
});

app.post('/api/donor/emergency-requests/:id/respond', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const requestId = Number.parseInt(req.params.id, 10);
  const note = cleanText(req.body?.availabilityNote, 400) || null;
  const withdraw = Boolean(req.body?.withdraw);

  const db = getDb();
  const emg = db
    .prepare(`SELECT id, status, organization_name, required_blood_group, created_by_user_id FROM emergency_blood_requests WHERE id = ?`)
    .get(requestId) as Record<string, unknown> | undefined;

  if (!emg || emg.status !== 'APPROVED') {
    res.status(400).json({ error: 'This emergency request is no longer active.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM emergency_responses WHERE request_id = ? AND donor_id = ?`)
    .get(requestId, req.user!.id) as { id: number } | undefined;

  const newStatus = withdraw ? 'WITHDRAWN' : 'VOLUNTEERED';
  if (existing) {
    db.prepare(`UPDATE emergency_responses SET status = ?, availability_note = ?, updated_at = datetime('now') WHERE id = ?`).run(
      newStatus,
      note,
      existing.id
    );
  } else if (!withdraw) {
    db.prepare(
      `INSERT INTO emergency_responses (request_id, donor_id, availability_note, status) VALUES (?, ?, ?, 'VOLUNTEERED')`
    ).run(requestId, req.user!.id, note);
  }

  if (!withdraw) {
    logActivity(
      req.user!.id,
      'DONOR',
      req.user!.fullName,
      'EMERGENCY_RESPONSE',
      'EMERGENCY',
      requestId,
      `Voluntarily expressed availability for ${String(emg.required_blood_group)} request at ${String(emg.organization_name)}.`
    );
  }

  res.json({
    status: newStatus,
    message: withdraw
      ? 'Your voluntary availability has been withdrawn.'
      : 'Thank you for volunteering. Your personal contact details remain private.',
  });
});

app.get('/api/donor/complaints', requireAuth, requireRole('DONOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM complaints WHERE submitted_by_user_id = ? ORDER BY created_at DESC`)
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      reporterName: String(r.reporter_name),
      reporterEmail: String(r.reporter_email),
      category: String(r.category),
      subject: String(r.subject),
      description: String(r.description),
      status: String(r.status),
      resolutionNotes: r.resolution_notes ? String(r.resolution_notes) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })),
  });
});

// ============================================================================
// 5. ORGANIZER DASHBOARD ENDPOINTS (OWNERSHIP-SCOPED)
// ============================================================================

app.get('/api/organizer/overview', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const db = getDb();
  const orgId = req.user!.id;
  const today = todayDateStr();

  const totalCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE organizer_id = ?`).get(orgId) as { cnt: number }).cnt;
  const upcomingCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE organizer_id = ? AND status = 'APPROVED' AND camp_date >= ?`).get(orgId, today) as { cnt: number }).cnt;
  const completedCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE organizer_id = ? AND status = 'COMPLETED'`).get(orgId) as { cnt: number }).cnt;
  const totalRegistrations = (db.prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ?`).get(orgId) as { cnt: number }).cnt;
  const approvedRegistrations = (db.prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ? AND r.status IN ('APPROVED','COMPLETED')`).get(orgId) as { cnt: number }).cnt;
  const pendingRegistrations = (db.prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ? AND r.status = 'PENDING'`).get(orgId) as { cnt: number }).cnt;
  const completedDonations = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_records dr JOIN donation_camps c ON c.id = dr.camp_id WHERE c.organizer_id = ? AND dr.completion_status = 'COMPLETED'`).get(orgId) as { cnt: number }).cnt;

  const recentActivity = db
    .prepare(
      `SELECT id, actor_role, actor_name, action, entity_type, entity_id, details, created_at
       FROM activity_history
       WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 8`
    )
    .all(orgId) as Array<Record<string, unknown>>;

  res.json({
    totalCamps,
    upcomingCamps,
    completedCamps,
    totalRegistrations,
    approvedRegistrations,
    pendingRegistrations,
    completedDonations,
    recentActivity: recentActivity.map((a) => ({
      id: Number(a.id),
      actorRole: a.actor_role ? String(a.actor_role) : null,
      actorName: String(a.actor_name),
      action: String(a.action),
      entityType: a.entity_type ? String(a.entity_type) : null,
      entityId: a.entity_id != null ? Number(a.entity_id) : null,
      details: a.details ? String(a.details) : null,
      createdAt: String(a.created_at),
    })),
  });
});

app.get('/api/organizer/camps', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, op.organization_name, op.organization_type,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id AND r.status IN ('PENDING','APPROVED','COMPLETED')) AS registered_count
       FROM donation_camps c
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       WHERE c.organizer_id = ?
       ORDER BY c.created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json({ items: rows.map(mapCampRow) });
});

app.post('/api/organizer/camps', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const title = cleanText(req.body?.title, 180);
  const description = cleanText(req.body?.description, 2000);
  const campDate = cleanText(req.body?.campDate, 10);
  const startTime = cleanText(req.body?.startTime, 8);
  const endTime = cleanText(req.body?.endTime, 8);
  const venueName = cleanText(req.body?.venueName, 180);
  const fullAddress = cleanText(req.body?.fullAddress, 400);
  const city = cleanText(req.body?.city, 100);
  const maxCapacity = Number.parseInt(String(req.body?.maxCapacity ?? '0'), 10);
  const requiredBloodGroups = cleanText(req.body?.requiredBloodGroups, 100) || null;
  const contactInfo = cleanText(req.body?.contactInfo, 190);
  const donorInstructions = cleanText(req.body?.donorInstructions, 1200) || null;
  const status = req.body?.submitForApproval === false ? 'DRAFT' : 'PENDING_APPROVAL';

  if (title.length < 4 || description.length < 15) {
    res.status(400).json({ error: 'Please provide a clear camp title and description.' });
    return;
  }
  if (!isValidDateStr(campDate) || campDate < todayDateStr()) {
    res.status(400).json({ error: 'Camp date must be today or a future date.' });
    return;
  }
  if (!isValidTimeStr(startTime) || !isValidTimeStr(endTime) || endTime <= startTime) {
    res.status(400).json({ error: 'End time must be after start time.' });
    return;
  }
  if (venueName.length < 3 || fullAddress.length < 5 || city.length < 2 || !contactInfo) {
    res.status(400).json({ error: 'Venue, address, city, and contact info are required.' });
    return;
  }
  if (!Number.isFinite(maxCapacity) || maxCapacity < 5 || maxCapacity > 1000) {
    res.status(400).json({ error: 'Maximum donor capacity must be between 5 and 1000.' });
    return;
  }

  const db = getDb();
  const insert = db
    .prepare(
      `INSERT INTO donation_camps (organizer_id, title, description, camp_date, start_time, end_time, venue_name, full_address, city, max_capacity, required_blood_groups, contact_info, donor_instructions, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id, title, description, campDate, startTime.slice(0, 5), endTime.slice(0, 5),
      venueName, fullAddress, city, maxCapacity, requiredBloodGroups, contactInfo, donorInstructions, status
    );

  const campId = Number(insert.lastInsertRowid);
  logActivity(
    req.user!.id,
    'ORGANIZER',
    req.user!.organizationName || req.user!.fullName,
    status === 'PENDING_APPROVAL' ? 'CAMP_SUBMITTED' : 'CAMP_DRAFT_CREATED',
    'CAMP',
    campId,
    `${title} (${city}, ${campDate}).`
  );
  res.status(201).json({
    id: campId,
    status,
    message: status === 'PENDING_APPROVAL' ? 'Camp submitted for Administrator approval.' : 'Camp saved as draft.',
  });
});

app.put('/api/organizer/camps/:id', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const campId = Number.parseInt(req.params.id, 10);
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM donation_camps WHERE id = ? AND organizer_id = ?`)
    .get(campId, req.user!.id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Camp not found or access denied.' });
    return;
  }
  if (['CANCELLED', 'COMPLETED'].includes(String(existing.status))) {
    res.status(400).json({ error: 'Cancelled or completed camps cannot be edited.' });
    return;
  }

  const title = cleanText(req.body?.title, 180) || String(existing.title);
  const description = cleanText(req.body?.description, 2000) || String(existing.description);
  const campDate = cleanText(req.body?.campDate, 10) || String(existing.camp_date);
  const startTime = (cleanText(req.body?.startTime, 8) || String(existing.start_time)).slice(0, 5);
  const endTime = (cleanText(req.body?.endTime, 8) || String(existing.end_time)).slice(0, 5);
  const venueName = cleanText(req.body?.venueName, 180) || String(existing.venue_name);
  const fullAddress = cleanText(req.body?.fullAddress, 400) || String(existing.full_address);
  const city = cleanText(req.body?.city, 100) || String(existing.city);
  const maxCapacity = Number.parseInt(String(req.body?.maxCapacity ?? existing.max_capacity), 10);
  const requiredBloodGroups = cleanText(req.body?.requiredBloodGroups, 100) || null;
  const contactInfo = cleanText(req.body?.contactInfo, 190) || String(existing.contact_info);
  const donorInstructions = cleanText(req.body?.donorInstructions, 1200) || null;

  if (!isValidDateStr(campDate) || !isValidTimeStr(startTime) || !isValidTimeStr(endTime) || endTime <= startTime) {
    res.status(400).json({ error: 'Provide a valid camp date and time window.' });
    return;
  }
  if (!Number.isFinite(maxCapacity) || maxCapacity < 5 || maxCapacity > 1000) {
    res.status(400).json({ error: 'Maximum capacity must be between 5 and 1000.' });
    return;
  }

  const majorChanged =
    campDate !== String(existing.camp_date) ||
    startTime !== String(existing.start_time).slice(0, 5) ||
    endTime !== String(existing.end_time).slice(0, 5) ||
    venueName !== String(existing.venue_name) ||
    fullAddress !== String(existing.full_address) ||
    city !== String(existing.city);

  const needsReapproval = existing.status === 'APPROVED' && majorChanged;
  const nextStatus = needsReapproval ? 'PENDING_APPROVAL' : String(existing.status);

  runInTransaction(() => {
    db.prepare(
      `UPDATE donation_camps
       SET title = ?, description = ?, camp_date = ?, start_time = ?, end_time = ?,
           venue_name = ?, full_address = ?, city = ?, max_capacity = ?,
           required_blood_groups = ?, contact_info = ?, donor_instructions = ?,
           status = ?, updated_at = datetime('now')
       WHERE id = ? AND organizer_id = ?`
    ).run(
      title, description, campDate, startTime, endTime,
      venueName, fullAddress, city, maxCapacity,
      requiredBloodGroups, contactInfo, donorInstructions,
      nextStatus, campId, req.user!.id
    );

    if (majorChanged) {
      const donors = db
        .prepare(`SELECT DISTINCT donor_id FROM camp_registrations WHERE camp_id = ? AND status IN ('PENDING','APPROVED')`)
        .all(campId) as Array<{ donor_id: number }>;
      for (const d of donors) {
        pushNotification(
          d.donor_id,
          'CAMP_UPDATED',
          'Camp Schedule Updated',
          `Details for "${title}" have been updated (${campDate}, ${startTime}–${endTime} at ${venueName}).${needsReapproval ? ' Pending Admin re-verification.' : ''}`,
          'CAMP',
          campId
        );
      }
    }
    logActivity(
      req.user!.id,
      'ORGANIZER',
      req.user!.organizationName || req.user!.fullName,
      needsReapproval ? 'CAMP_SENT_REAPPROVAL' : 'CAMP_UPDATED',
      'CAMP',
      campId,
      `Updated camp "${title}".`
    );
  });

  res.json({
    status: nextStatus,
    needsReapproval,
    message: needsReapproval
      ? 'Camp updated and sent back for Administrator re-approval because key schedule or venue details changed.'
      : 'Camp details updated successfully.',
  });
});

app.post('/api/organizer/camps/:id/submit', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const campId = Number.parseInt(req.params.id, 10);
  const db = getDb();
  const camp = db
    .prepare(`SELECT id, title, status FROM donation_camps WHERE id = ? AND organizer_id = ?`)
    .get(campId, req.user!.id) as Record<string, unknown> | undefined;

  if (!camp) {
    res.status(404).json({ error: 'Camp not found.' });
    return;
  }
  if (!['DRAFT', 'REJECTED'].includes(String(camp.status))) {
    res.status(400).json({ error: 'Only draft or rejected camps can be submitted for approval.' });
    return;
  }
  db.prepare(`UPDATE donation_camps SET status = 'PENDING_APPROVAL', review_reason = NULL, updated_at = datetime('now') WHERE id = ?`).run(campId);
  logActivity(req.user!.id, 'ORGANIZER', req.user!.organizationName || req.user!.fullName, 'CAMP_SUBMITTED', 'CAMP', campId, `Submitted "${String(camp.title)}" for Admin approval.`);
  res.json({ message: 'Camp submitted for Administrator approval.' });
});

app.post('/api/organizer/camps/:id/cancel', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const campId = Number.parseInt(req.params.id, 10);
  const reason = cleanText(req.body?.reason, 400) || 'Cancelled by camp organizer.';
  const db = getDb();
  const camp = db
    .prepare(`SELECT id, title, status FROM donation_camps WHERE id = ? AND organizer_id = ?`)
    .get(campId, req.user!.id) as Record<string, unknown> | undefined;

  if (!camp) {
    res.status(404).json({ error: 'Camp not found.' });
    return;
  }
  if (['CANCELLED', 'COMPLETED'].includes(String(camp.status))) {
    res.status(400).json({ error: 'This camp is already closed.' });
    return;
  }

  runInTransaction(() => {
    db.prepare(`UPDATE donation_camps SET status = 'CANCELLED', review_reason = ?, updated_at = datetime('now') WHERE id = ?`).run(reason, campId);
    const donors = db
      .prepare(`SELECT DISTINCT donor_id FROM camp_registrations WHERE camp_id = ? AND status IN ('PENDING','APPROVED')`)
      .all(campId) as Array<{ donor_id: number }>;
    for (const d of donors) {
      pushNotification(
        d.donor_id,
        'CAMP_CANCELLED',
        'Donation Camp Cancelled',
        `"${String(camp.title)}" has been cancelled. Note: ${reason}`,
        'CAMP',
        campId
      );
    }
    db.prepare(`UPDATE camp_registrations SET status = 'CANCELLED', updated_at = datetime('now') WHERE camp_id = ? AND status IN ('PENDING','APPROVED')`).run(campId);
    logActivity(req.user!.id, 'ORGANIZER', req.user!.organizationName || req.user!.fullName, 'CAMP_CANCELLED', 'CAMP', campId, reason);
  });

  res.json({ message: 'Camp cancelled and registered donors have been notified.' });
});

app.get('/api/organizer/registrations', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const db = getDb();
  const campId = Number.parseInt(String(req.query.campId ?? ''), 10);
  const status = cleanText(req.query.status, 20).toUpperCase();

  const where: string[] = [`c.organizer_id = ?`];
  const params: Array<string | number> = [req.user!.id];
  if (Number.isFinite(campId) && campId > 0) {
    where.push(`r.camp_id = ?`);
    params.push(campId);
  }
  if (['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'].includes(status)) {
    where.push(`r.status = ?`);
    params.push(status);
  }

  const rows = db
    .prepare(
      `SELECT r.*, c.title AS camp_title, c.camp_date, c.start_time, c.end_time, c.venue_name, c.city AS camp_city,
              op.organization_name, u.full_name AS donor_name, dp.blood_group AS donor_blood_group, dp.city AS donor_city
       FROM camp_registrations r
       JOIN donation_camps c ON c.id = r.camp_id
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       JOIN users u ON u.id = r.donor_id
       JOIN donor_profiles dp ON dp.user_id = r.donor_id
       WHERE ${where.join(' AND ')}
       ORDER BY r.created_at DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(mapRegistrationRow) });
});

app.post('/api/organizer/registrations/:id/approve', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const regId = Number.parseInt(req.params.id, 10);
  const result = runInTransaction(() => {
    const db = getDb();
    const reg = db
      .prepare(
        `SELECT r.id, r.donor_id, r.camp_id, r.registration_code, r.status, c.title, c.max_capacity, c.organizer_id
         FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id
         WHERE r.id = ? AND c.organizer_id = ?`
      )
      .get(regId, req.user!.id) as Record<string, unknown> | undefined;

    if (!reg) return { error: 'Registration not found or access denied.', status: 404 as const };
    if (reg.status !== 'PENDING') return { error: 'Only pending registrations can be approved.', status: 400 as const };

    const approvedCount = Number(
      (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations WHERE camp_id = ? AND status IN ('APPROVED','COMPLETED')`)
          .get(Number(reg.camp_id)) as { cnt: number }
      ).cnt
    );
    if (approvedCount >= Number(reg.max_capacity)) {
      return { error: 'Camp approved capacity is full.', status: 409 as const };
    }

    db.prepare(`UPDATE camp_registrations SET status = 'APPROVED', reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(
      req.user!.id,
      regId
    );
    pushNotification(
      Number(reg.donor_id),
      'REGISTRATION_APPROVED',
      'Camp Registration Approved',
      `Your registration (${String(reg.registration_code)}) for "${String(reg.title)}" has been approved.`,
      'CAMP',
      Number(reg.camp_id)
    );
    logActivity(req.user!.id, 'ORGANIZER', req.user!.organizationName || req.user!.fullName, 'REGISTRATION_APPROVED', 'REGISTRATION', regId, `Approved ${String(reg.registration_code)}.`);
    return { status: 200 as const };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ message: 'Registration approved.' });
});

app.post('/api/organizer/registrations/:id/reject', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const regId = Number.parseInt(req.params.id, 10);
  const reason = cleanText(req.body?.reason, 400);
  if (reason.length < 4) {
    res.status(400).json({ error: 'Please provide a brief rejection reason.' });
    return;
  }

  const db = getDb();
  const reg = db
    .prepare(
      `SELECT r.id, r.donor_id, r.camp_id, r.registration_code, r.status, c.title
       FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id
       WHERE r.id = ? AND c.organizer_id = ?`
    )
    .get(regId, req.user!.id) as Record<string, unknown> | undefined;

  if (!reg) {
    res.status(404).json({ error: 'Registration not found or access denied.' });
    return;
  }
  if (reg.status !== 'PENDING') {
    res.status(400).json({ error: 'Only pending registrations can be rejected.' });
    return;
  }

  db.prepare(
    `UPDATE camp_registrations SET status = 'REJECTED', rejection_reason = ?, reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
  ).run(reason, req.user!.id, regId);
  pushNotification(
    Number(reg.donor_id),
    'REGISTRATION_REJECTED',
    'Registration Not Approved',
    `Registration ${String(reg.registration_code)} for "${String(reg.title)}" was declined. Reason: ${reason}`,
    'CAMP',
    Number(reg.camp_id)
  );
  logActivity(req.user!.id, 'ORGANIZER', req.user!.organizationName || req.user!.fullName, 'REGISTRATION_REJECTED', 'REGISTRATION', regId, `Rejected ${String(reg.registration_code)}: ${reason}`);
  res.json({ message: 'Registration rejected.' });
});

app.post('/api/organizer/registrations/:id/attendance', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const regId = Number.parseInt(req.params.id, 10);
  const attended = req.body?.attended !== false ? 1 : 0;
  const db = getDb();
  const reg = db
    .prepare(
      `SELECT r.id, r.status, r.registration_code FROM camp_registrations r
       JOIN donation_camps c ON c.id = r.camp_id
       WHERE r.id = ? AND c.organizer_id = ?`
    )
    .get(regId, req.user!.id) as Record<string, unknown> | undefined;

  if (!reg) {
    res.status(404).json({ error: 'Registration not found or access denied.' });
    return;
  }
  if (!['APPROVED', 'COMPLETED'].includes(String(reg.status))) {
    res.status(400).json({ error: 'Attendance can only be marked for approved registrations.' });
    return;
  }
  db.prepare(`UPDATE camp_registrations SET attendance_marked = ?, updated_at = datetime('now') WHERE id = ?`).run(attended, regId);
  res.json({ message: attended ? 'Attendance marked.' : 'Attendance cleared.' });
});

app.post('/api/organizer/registrations/:id/complete-donation', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const regId = Number.parseInt(req.params.id, 10);
  const donationDate = cleanText(req.body?.donationDate, 10) || todayDateStr();
  const screeningOutcome = cleanText(req.body?.screeningOutcome, 255);
  const completionStatus = cleanText(req.body?.completionStatus, 20).toUpperCase() || 'COMPLETED';
  const medicalNotes = cleanText(req.body?.medicalNotes, 600) || null;

  if (!isValidDateStr(donationDate)) {
    res.status(400).json({ error: 'Please provide a valid completion date.' });
    return;
  }
  if (screeningOutcome.length < 4) {
    res.status(400).json({ error: 'Please record the screening outcome noted by qualified medical personnel.' });
    return;
  }
  if (!['COMPLETED', 'DEFERRED', 'CANCELLED'].includes(completionStatus)) {
    res.status(400).json({ error: 'Invalid completion status.' });
    return;
  }

  const result = runInTransaction(() => {
    const db = getDb();
    const reg = db
      .prepare(
        `SELECT r.id, r.camp_id, r.donor_id, r.status, r.registration_code, c.title
         FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id
         WHERE r.id = ? AND c.organizer_id = ?`
      )
      .get(regId, req.user!.id) as Record<string, unknown> | undefined;

    if (!reg) return { error: 'Registration not found or access denied.', status: 404 as const };
    if (reg.status !== 'APPROVED') return { error: 'Only approved registrations can have a donation recorded.', status: 400 as const };

    const existingRecord = db.prepare(`SELECT id FROM donation_records WHERE registration_id = ?`).get(regId);
    if (existingRecord) return { error: 'A donation record already exists for this registration.', status: 409 as const };

    db.prepare(
      `INSERT INTO donation_records (registration_id, camp_id, donor_id, recorded_by_user_id, donation_date, screening_outcome, completion_status, medical_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(regId, Number(reg.camp_id), Number(reg.donor_id), req.user!.id, donationDate, screeningOutcome, completionStatus, medicalNotes);

    db.prepare(`UPDATE camp_registrations SET status = 'COMPLETED', attendance_marked = 1, updated_at = datetime('now') WHERE id = ?`).run(regId);
    pushNotification(
      Number(reg.donor_id),
      'DONATION_COMPLETED',
      completionStatus === 'COMPLETED' ? 'Donation Recorded' : 'Donation Screening Recorded',
      `Your record for "${String(reg.title)}" (${String(reg.registration_code)}) on ${donationDate} has been updated to ${completionStatus}.`,
      'CAMP',
      Number(reg.camp_id)
    );
    logActivity(
      req.user!.id,
      'ORGANIZER',
      req.user!.organizationName || req.user!.fullName,
      'DONATION_RECORDED',
      'REGISTRATION',
      regId,
      `Recorded ${completionStatus} for ${String(reg.registration_code)}.`
    );
    return { status: 201 as const };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ message: 'Donation record saved and donor notified.' });
});

app.get('/api/organizer/emergency-requests', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM emergency_responses er WHERE er.request_id = e.id AND er.status != 'WITHDRAWN') AS response_count
       FROM emergency_blood_requests e
       WHERE e.created_by_user_id = ?
       ORDER BY e.created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json({ items: rows.map(mapEmergencyRow) });
});

app.post('/api/organizer/emergency-requests', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const organizationName = cleanText(req.body?.organizationName, 180) || req.user!.organizationName || '';
  const requiredBloodGroup = cleanText(req.body?.requiredBloodGroup, 5);
  const unitsNeeded = Number.parseInt(String(req.body?.unitsNeeded ?? '1'), 10);
  const city = cleanText(req.body?.city, 100);
  const requiredDate = cleanText(req.body?.requiredDate, 10);
  const urgency = cleanText(req.body?.urgency, 20).toUpperCase() || 'HIGH';
  const contactInstructions = cleanText(req.body?.contactInstructions, 800);
  const clinicalReference = cleanText(req.body?.clinicalReference, 120) || null;

  if (!organizationName || !BLOOD_GROUPS.includes(requiredBloodGroup as typeof BLOOD_GROUPS[number])) {
    res.status(400).json({ error: 'Valid organization name and blood group are required.' });
    return;
  }
  if (!Number.isFinite(unitsNeeded) || unitsNeeded < 1 || unitsNeeded > 50) {
    res.status(400).json({ error: 'Units needed must be between 1 and 50.' });
    return;
  }
  if (!city || !isValidDateStr(requiredDate) || requiredDate < todayDateStr()) {
    res.status(400).json({ error: 'Valid city and required date are needed.' });
    return;
  }
  if (!['STANDARD', 'HIGH', 'CRITICAL'].includes(urgency)) {
    res.status(400).json({ error: 'Select a valid urgency level.' });
    return;
  }
  if (contactInstructions.length < 10) {
    res.status(400).json({ error: 'Provide clear verified hospital/organization coordination instructions.' });
    return;
  }

  const db = getDb();
  const insert = db
    .prepare(
      `INSERT INTO emergency_blood_requests (created_by_user_id, organization_name, required_blood_group, units_needed, city, required_date, urgency, status, contact_instructions, clinical_reference)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', ?, ?)`
    )
    .run(req.user!.id, organizationName, requiredBloodGroup, unitsNeeded, city, requiredDate, urgency, contactInstructions, clinicalReference);

  const id = Number(insert.lastInsertRowid);
  logActivity(req.user!.id, 'ORGANIZER', req.user!.organizationName || req.user!.fullName, 'EMERGENCY_SUBMITTED', 'EMERGENCY', id, `Requested ${unitsNeeded} unit(s) of ${requiredBloodGroup} in ${city}.`);
  res.status(201).json({ id, message: 'Emergency request submitted for Administrator verification.' });
});

app.get('/api/organizer/reports', requireAuth, requireRole('ORGANIZER'), (req: AuthedRequest, res) => {
  const db = getDb();
  const orgId = req.user!.id;

  const summary = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM donation_camps WHERE organizer_id = ?) AS totalCamps,
         (SELECT COUNT(*) FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ?) AS totalRegistrations,
         (SELECT COUNT(*) FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ? AND r.status IN ('APPROVED','COMPLETED')) AS approvedRegistrations,
         (SELECT COUNT(*) FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ? AND r.status = 'REJECTED') AS rejectedRegistrations,
         (SELECT COUNT(*) FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = ? AND r.attendance_marked = 1) AS attendance,
         (SELECT COUNT(*) FROM donation_records dr JOIN donation_camps c ON c.id = dr.camp_id WHERE c.organizer_id = ? AND dr.completion_status = 'COMPLETED') AS completedDonations`
    )
    .get(orgId, orgId, orgId, orgId, orgId, orgId) as Record<string, number>;

  const campWise = db
    .prepare(
      `SELECT c.id, c.title, c.camp_date, c.city, c.status, c.max_capacity,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id) AS total_registrations,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id AND r.status IN ('APPROVED','COMPLETED')) AS approved_count,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id AND r.attendance_marked = 1) AS attended_count,
              (SELECT COUNT(*) FROM donation_records dr WHERE dr.camp_id = c.id AND dr.completion_status = 'COMPLETED') AS completed_count
       FROM donation_camps c
       WHERE c.organizer_id = ?
       ORDER BY c.camp_date DESC`
    )
    .all(orgId) as Array<Record<string, unknown>>;

  res.json({
    summary,
    campWise: campWise.map((row) => ({
      id: Number(row.id),
      title: String(row.title),
      campDate: String(row.camp_date),
      city: String(row.city),
      status: String(row.status),
      maxCapacity: Number(row.max_capacity),
      totalRegistrations: Number(row.total_registrations),
      approvedCount: Number(row.approved_count),
      attendedCount: Number(row.attended_count),
      completedCount: Number(row.completed_count),
    })),
  });
});

// ============================================================================
// 6. ADMIN DASHBOARD ENDPOINTS
// ============================================================================

app.get('/api/admin/overview', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  const today = todayDateStr();
  const totalDonors = (db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'DONOR'`).get() as { cnt: number }).cnt;
  const totalOrganizers = (db.prepare(`SELECT COUNT(*) AS cnt FROM organizer_profiles`).get() as { cnt: number }).cnt;
  const pendingOrganizers = (db.prepare(`SELECT COUNT(*) AS cnt FROM organizer_profiles WHERE verification_status = 'PENDING'`).get() as { cnt: number }).cnt;
  const totalCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps`).get() as { cnt: number }).cnt;
  const pendingCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE status = 'PENDING_APPROVAL'`).get() as { cnt: number }).cnt;
  const upcomingCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE status = 'APPROVED' AND camp_date >= ?`).get(today) as { cnt: number }).cnt;
  const completedCamps = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_camps WHERE status = 'COMPLETED'`).get() as { cnt: number }).cnt;
  const totalRegistrations = (db.prepare(`SELECT COUNT(*) AS cnt FROM camp_registrations`).get() as { cnt: number }).cnt;
  const completedDonations = (db.prepare(`SELECT COUNT(*) AS cnt FROM donation_records WHERE completion_status = 'COMPLETED'`).get() as { cnt: number }).cnt;
  const activeEmergencyRequests = (db.prepare(`SELECT COUNT(*) AS cnt FROM emergency_blood_requests WHERE status = 'APPROVED'`).get() as { cnt: number }).cnt;
  const pendingEmergencyRequests = (db.prepare(`SELECT COUNT(*) AS cnt FROM emergency_blood_requests WHERE status = 'PENDING_VERIFICATION'`).get() as { cnt: number }).cnt;
  const openComplaints = (db.prepare(`SELECT COUNT(*) AS cnt FROM complaints WHERE status IN ('OPEN','IN_PROGRESS')`).get() as { cnt: number }).cnt;

  res.json({
    totalDonors,
    totalOrganizers,
    pendingOrganizers,
    totalCamps,
    pendingCamps,
    upcomingCamps,
    completedCamps,
    totalRegistrations,
    completedDonations,
    activeEmergencyRequests,
    pendingEmergencyRequests,
    openComplaints,
  });
});

app.get('/api/admin/donors', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const search = cleanText(req.query.search, 120);
  const bloodGroup = cleanText(req.query.bloodGroup, 5);
  const city = cleanText(req.query.city, 100);

  const where: string[] = [`u.role = 'DONOR'`];
  const params: string[] = [];
  if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup as typeof BLOOD_GROUPS[number])) {
    where.push(`d.blood_group = ?`);
    params.push(bloodGroup);
  }
  if (city) {
    where.push(`LOWER(d.city) = LOWER(?)`);
    params.push(city);
  }
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    where.push(`(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(d.city) LIKE ?)`);
    params.push(like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.mobile_number, u.account_status, u.created_at,
              d.blood_group, d.city, d.area, d.date_of_birth,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.donor_id = u.id) AS registration_count,
              (SELECT COUNT(*) FROM donation_records dr WHERE dr.donor_id = u.id AND dr.completion_status = 'COMPLETED') AS donation_count
       FROM users u
       JOIN donor_profiles d ON d.user_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY u.created_at DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      fullName: String(r.full_name),
      email: String(r.email),
      mobileNumber: String(r.mobile_number),
      accountStatus: String(r.account_status),
      bloodGroup: String(r.blood_group),
      city: String(r.city),
      area: String(r.area),
      dateOfBirth: String(r.date_of_birth),
      registrationCount: Number(r.registration_count),
      donationCount: Number(r.donation_count),
      createdAt: String(r.created_at),
    })),
  });
});

app.patch('/api/admin/donors/:id/status', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const donorId = Number.parseInt(req.params.id, 10);
  const status = cleanText(req.body?.status, 20).toUpperCase();
  if (!['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status)) {
    res.status(400).json({ error: 'Invalid account status.' });
    return;
  }
  const db = getDb();
  const donor = db.prepare(`SELECT id, full_name FROM users WHERE id = ? AND role = 'DONOR'`).get(donorId) as { id: number; full_name: string } | undefined;
  if (!donor) {
    res.status(404).json({ error: 'Donor account not found.' });
    return;
  }
  db.prepare(`UPDATE users SET account_status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, donorId);
  if (status !== 'ACTIVE') revokeUserSessions(donorId);
  logActivity(req.user!.id, 'ADMIN', req.user!.fullName, 'DONOR_STATUS_UPDATED', 'USER', donorId, `Set ${donor.full_name} status to ${status}.`);
  res.json({ message: `Donor account updated to ${status}.` });
});

app.get('/api/admin/organizers', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const status = cleanText(req.query.status, 20).toUpperCase();
  const where = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(status) ? `WHERE op.verification_status = ?` : '';
  const params = where ? [status] : [];

  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.mobile_number, u.account_status, u.created_at,
              op.organization_name, op.contact_person, op.organization_type, op.license_reference,
              op.city, op.address, op.verification_status, op.verification_notes, op.approved_at,
              (SELECT COUNT(*) FROM donation_camps c WHERE c.organizer_id = u.id) AS camp_count,
              (SELECT COUNT(*) FROM donation_records dr JOIN donation_camps c ON c.id = dr.camp_id WHERE c.organizer_id = u.id AND dr.completion_status = 'COMPLETED') AS completed_donations
       FROM organizer_profiles op
       JOIN users u ON u.id = op.user_id
       ${where}
       ORDER BY CASE op.verification_status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, u.created_at DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      email: String(r.email),
      mobileNumber: String(r.mobile_number),
      accountStatus: String(r.account_status),
      organizationName: String(r.organization_name),
      contactPerson: String(r.contact_person),
      organizationType: String(r.organization_type),
      licenseReference: r.license_reference ? String(r.license_reference) : null,
      city: String(r.city),
      address: String(r.address),
      verificationStatus: String(r.verification_status),
      verificationNotes: r.verification_notes ? String(r.verification_notes) : null,
      approvedAt: r.approved_at ? String(r.approved_at) : null,
      campCount: Number(r.camp_count),
      completedDonations: Number(r.completed_donations),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/admin/organizers/:id/:action', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const orgId = Number.parseInt(req.params.id, 10);
  const action = req.params.action;
  const reason = cleanText(req.body?.reason, 400);

  if (!['approve', 'reject', 'suspend', 'reactivate'].includes(action)) {
    res.status(400).json({ error: 'Invalid organizer action.' });
    return;
  }
  if (action === 'reject' && reason.length < 4) {
    res.status(400).json({ error: 'Please provide a rejection reason.' });
    return;
  }

  const db = getDb();
  const org = db
    .prepare(`SELECT op.user_id, op.organization_name FROM organizer_profiles op WHERE op.user_id = ?`)
    .get(orgId) as { user_id: number; organization_name: string } | undefined;
  if (!org) {
    res.status(404).json({ error: 'Organizer not found.' });
    return;
  }

  const verificationStatus = action === 'approve' || action === 'reactivate' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'SUSPENDED';
  const accountStatus = action === 'approve' || action === 'reactivate' ? 'ACTIVE' : action === 'reject' ? 'REJECTED' : 'SUSPENDED';

  runInTransaction(() => {
    db.prepare(
      `UPDATE organizer_profiles
       SET verification_status = ?, verification_notes = ?, approved_by_user_id = ?,
           approved_at = CASE WHEN ? IN ('approve','reactivate') THEN datetime('now') ELSE approved_at END,
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(verificationStatus, reason || null, req.user!.id, action, orgId);

    db.prepare(`UPDATE users SET account_status = ?, rejection_reason = ?, updated_at = datetime('now') WHERE id = ?`).run(
      accountStatus,
      action === 'reject' ? reason : null,
      orgId
    );
    if (accountStatus !== 'ACTIVE') revokeUserSessions(orgId);

    pushNotification(
      orgId,
      verificationStatus === 'APPROVED' ? 'ORGANIZER_APPROVED' : 'ORGANIZER_REJECTED',
      `Organizer Account ${verificationStatus}`,
      verificationStatus === 'APPROVED'
        ? `Your organization "${org.organization_name}" is verified and can now create donation camps.`
        : `Status updated to ${verificationStatus}.${reason ? ` Note: ${reason}` : ''}`,
      'ORGANIZER',
      orgId
    );
    logActivity(
      req.user!.id,
      'ADMIN',
      req.user!.fullName,
      `ORGANIZER_${action.toUpperCase()}`,
      'ORGANIZER',
      orgId,
      `${org.organization_name} -> ${verificationStatus}${reason ? ` (${reason})` : ''}`
    );
  });

  res.json({ message: `Organizer ${action} action completed.` });
});

app.get('/api/admin/camps', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const status = cleanText(req.query.status, 30).toUpperCase();
  const search = cleanText(req.query.search, 120);

  const where: string[] = ['1=1'];
  const params: string[] = [];
  if (['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'].includes(status)) {
    where.push(`c.status = ?`);
    params.push(status);
  }
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    where.push(`(LOWER(c.title) LIKE ? OR LOWER(c.city) LIKE ? OR LOWER(op.organization_name) LIKE ?)`);
    params.push(like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT c.*, op.organization_name, op.organization_type,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id AND r.status IN ('PENDING','APPROVED','COMPLETED')) AS registered_count
       FROM donation_camps c
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       WHERE ${where.join(' AND ')}
       ORDER BY CASE c.status WHEN 'PENDING_APPROVAL' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, c.camp_date ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({ items: rows.map(mapCampRow) });
});

app.post('/api/admin/camps/:id/:action', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const campId = Number.parseInt(req.params.id, 10);
  const action = req.params.action;
  const reason = cleanText(req.body?.reason, 400);

  if (!['approve', 'reject', 'cancel', 'complete'].includes(action)) {
    res.status(400).json({ error: 'Invalid camp action.' });
    return;
  }
  if (action === 'reject' && reason.length < 4) {
    res.status(400).json({ error: 'Please provide a rejection reason.' });
    return;
  }

  const db = getDb();
  const camp = db
    .prepare(`SELECT id, organizer_id, title, status FROM donation_camps WHERE id = ?`)
    .get(campId) as Record<string, unknown> | undefined;
  if (!camp) {
    res.status(404).json({ error: 'Donation camp not found.' });
    return;
  }

  const nextStatus = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : action === 'cancel' ? 'CANCELLED' : 'COMPLETED';
  runInTransaction(() => {
    db.prepare(
      `UPDATE donation_camps SET status = ?, review_reason = ?, reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
    ).run(nextStatus, reason || null, req.user!.id, campId);

    pushNotification(
      Number(camp.organizer_id),
      action === 'cancel' ? 'CAMP_CANCELLED' : 'CAMP_UPDATED',
      `Camp ${nextStatus.replace('_', ' ')}`,
      `Your camp "${String(camp.title)}" is now marked ${nextStatus}.${reason ? ` Note: ${reason}` : ''}`,
      'CAMP',
      campId
    );
    if (action === 'cancel') {
      const donors = db
        .prepare(`SELECT DISTINCT donor_id FROM camp_registrations WHERE camp_id = ? AND status IN ('PENDING','APPROVED')`)
        .all(campId) as Array<{ donor_id: number }>;
      for (const d of donors) {
        pushNotification(d.donor_id, 'CAMP_CANCELLED', 'Camp Cancelled', `"${String(camp.title)}" has been cancelled by Administration.${reason ? ` ${reason}` : ''}`, 'CAMP', campId);
      }
      db.prepare(`UPDATE camp_registrations SET status = 'CANCELLED', updated_at = datetime('now') WHERE camp_id = ? AND status IN ('PENDING','APPROVED')`).run(campId);
    }
    logActivity(req.user!.id, 'ADMIN', req.user!.fullName, `CAMP_${nextStatus}`, 'CAMP', campId, `"${String(camp.title)}" -> ${nextStatus}.`);
  });

  res.json({ message: `Camp updated to ${nextStatus}.` });
});

app.get('/api/admin/camps/:id/registrations', requireAuth, requireRole('ADMIN'), (req, res) => {
  const campId = Number.parseInt(req.params.id, 10);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.*, c.title AS camp_title, c.camp_date, c.start_time, c.end_time, c.venue_name, c.city AS camp_city,
              op.organization_name, u.full_name AS donor_name, dp.blood_group AS donor_blood_group, dp.city AS donor_city
       FROM camp_registrations r
       JOIN donation_camps c ON c.id = r.camp_id
       JOIN organizer_profiles op ON op.user_id = c.organizer_id
       JOIN users u ON u.id = r.donor_id
       JOIN donor_profiles dp ON dp.user_id = r.donor_id
       WHERE r.camp_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(campId) as Array<Record<string, unknown>>;
  res.json({ items: rows.map(mapRegistrationRow) });
});

app.get('/api/admin/emergency-requests', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM emergency_responses er WHERE er.request_id = e.id AND er.status != 'WITHDRAWN') AS response_count
       FROM emergency_blood_requests e
       ORDER BY CASE e.status WHEN 'PENDING_VERIFICATION' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, e.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  res.json({ items: rows.map(mapEmergencyRow) });
});

app.post('/api/admin/emergency-requests', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const organizationName = cleanText(req.body?.organizationName, 180);
  const requiredBloodGroup = cleanText(req.body?.requiredBloodGroup, 5);
  const unitsNeeded = Number.parseInt(String(req.body?.unitsNeeded ?? '1'), 10);
  const city = cleanText(req.body?.city, 100);
  const requiredDate = cleanText(req.body?.requiredDate, 10);
  const urgency = cleanText(req.body?.urgency, 20).toUpperCase() || 'HIGH';
  const contactInstructions = cleanText(req.body?.contactInstructions, 800);
  const clinicalReference = cleanText(req.body?.clinicalReference, 120) || null;

  if (!organizationName || !BLOOD_GROUPS.includes(requiredBloodGroup as typeof BLOOD_GROUPS[number]) || !city || !isValidDateStr(requiredDate) || contactInstructions.length < 10) {
    res.status(400).json({ error: 'Please complete all required emergency request fields.' });
    return;
  }

  const db = getDb();
  const insert = db
    .prepare(
      `INSERT INTO emergency_blood_requests (created_by_user_id, organization_name, required_blood_group, units_needed, city, required_date, urgency, status, contact_instructions, clinical_reference, verified_by_user_id, verified_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?, ?, ?, datetime('now'))`
    )
    .run(req.user!.id, organizationName, requiredBloodGroup, Math.max(1, unitsNeeded), city, requiredDate, urgency, contactInstructions, clinicalReference, req.user!.id);

  const id = Number(insert.lastInsertRowid);
  const matchingDonors = db
    .prepare(`SELECT u.id FROM users u JOIN donor_profiles d ON d.user_id = u.id WHERE u.role = 'DONOR' AND u.account_status = 'ACTIVE' AND d.emergency_alerts_enabled = 1 AND d.blood_group = ?`)
    .all(requiredBloodGroup) as Array<{ id: number }>;
  for (const d of matchingDonors) {
    pushNotification(d.id, 'EMERGENCY_REQUEST', `Urgent ${requiredBloodGroup} Blood Request`, `${organizationName} in ${city} needs ${unitsNeeded} unit(s) by ${requiredDate}.`, 'EMERGENCY', id);
  }
  logActivity(req.user!.id, 'ADMIN', req.user!.fullName, 'EMERGENCY_VERIFIED', 'EMERGENCY', id, `Published verified ${requiredBloodGroup} request for ${organizationName}.`);
  res.status(201).json({ id, message: 'Verified emergency request published and matching donors notified.' });
});

app.post('/api/admin/emergency-requests/:id/verify', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const decision = cleanText(req.body?.decision, 20).toUpperCase();
  const reviewNotes = cleanText(req.body?.reviewNotes, 400) || null;
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
    return;
  }

  const db = getDb();
  const emg = db.prepare(`SELECT * FROM emergency_blood_requests WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!emg) {
    res.status(404).json({ error: 'Emergency request not found.' });
    return;
  }

  runInTransaction(() => {
    db.prepare(
      `UPDATE emergency_blood_requests SET status = ?, review_notes = ?, verified_by_user_id = ?, verified_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
    ).run(decision, reviewNotes, req.user!.id, id);

    if (decision === 'APPROVED') {
      const matchingDonors = db
        .prepare(`SELECT u.id FROM users u JOIN donor_profiles d ON d.user_id = u.id WHERE u.role = 'DONOR' AND u.account_status = 'ACTIVE' AND d.emergency_alerts_enabled = 1 AND d.blood_group = ?`)
        .all(String(emg.required_blood_group)) as Array<{ id: number }>;
      for (const d of matchingDonors) {
        pushNotification(
          d.id,
          'EMERGENCY_REQUEST',
          `Urgent ${String(emg.required_blood_group)} Blood Request`,
          `${String(emg.organization_name)} in ${String(emg.city)} requires ${String(emg.units_needed)} unit(s) by ${String(emg.required_date)}.`,
          'EMERGENCY',
          id
        );
      }
    }
    logActivity(req.user!.id, 'ADMIN', req.user!.fullName, `EMERGENCY_${decision}`, 'EMERGENCY', id, `${String(emg.organization_name)} (${String(emg.required_blood_group)}) -> ${decision}.`);
  });

  res.json({ message: `Emergency request marked ${decision}.` });
});

app.post('/api/admin/emergency-requests/:id/status', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const status = cleanText(req.body?.status, 20).toUpperCase();
  if (!['FULFILLED', 'EXPIRED'].includes(status)) {
    res.status(400).json({ error: 'Status must be FULFILLED or EXPIRED.' });
    return;
  }
  const db = getDb();
  const emg = db.prepare(`SELECT id, organization_name FROM emergency_blood_requests WHERE id = ?`).get(id) as { id: number; organization_name: string } | undefined;
  if (!emg) {
    res.status(404).json({ error: 'Emergency request not found.' });
    return;
  }
  db.prepare(`UPDATE emergency_blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  logActivity(req.user!.id, 'ADMIN', req.user!.fullName, `EMERGENCY_${status}`, 'EMERGENCY', id, `${emg.organization_name} marked ${status}.`);
  res.json({ message: `Request marked ${status}.` });
});

app.get('/api/admin/complaints', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const status = cleanText(req.query.status, 20).toUpperCase();
  const where = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'].includes(status) ? `WHERE status = ?` : '';
  const params = where ? [status] : [];
  const rows = db.prepare(`SELECT * FROM complaints ${where} ORDER BY created_at DESC`).all(...params) as Array<Record<string, unknown>>;
  res.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      reporterName: String(r.reporter_name),
      reporterEmail: String(r.reporter_email),
      category: String(r.category),
      subject: String(r.subject),
      description: String(r.description),
      status: String(r.status),
      resolutionNotes: r.resolution_notes ? String(r.resolution_notes) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })),
  });
});

app.patch('/api/admin/complaints/:id', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const status = cleanText(req.body?.status, 20).toUpperCase();
  const resolutionNotes = cleanText(req.body?.resolutionNotes, 800) || null;
  if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'].includes(status)) {
    res.status(400).json({ error: 'Invalid complaint status.' });
    return;
  }

  const db = getDb();
  const row = db.prepare(`SELECT id, submitted_by_user_id, subject FROM complaints WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  db.prepare(`UPDATE complaints SET status = ?, resolution_notes = ?, handled_by_user_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status,
    resolutionNotes,
    req.user!.id,
    id
  );
  if (row.submitted_by_user_id) {
    pushNotification(
      Number(row.submitted_by_user_id),
      'COMPLAINT_UPDATE',
      `Support Case ${status.replace('_', ' ')}`,
      `Your inquiry "${String(row.subject)}" is now ${status}.${resolutionNotes ? ` Note: ${resolutionNotes}` : ''}`,
      'COMPLAINT',
      id
    );
  }
  logActivity(req.user!.id, 'ADMIN', req.user!.fullName, 'COMPLAINT_UPDATED', 'COMPLAINT', id, `"${String(row.subject)}" -> ${status}.`);
  res.json({ message: 'Complaint updated successfully.' });
});

app.get('/api/admin/reports', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();

  const bloodGroups = db
    .prepare(`SELECT blood_group AS label, COUNT(*) AS value FROM donor_profiles GROUP BY blood_group ORDER BY value DESC, blood_group ASC`)
    .all() as Array<{ label: string; value: number }>;

  const cityDonors = db
    .prepare(`SELECT city AS label, COUNT(*) AS value FROM donor_profiles GROUP BY city ORDER BY value DESC LIMIT 8`)
    .all() as Array<{ label: string; value: number }>;

  const monthlyDonations = db
    .prepare(
      `SELECT strftime('%Y-%m', donation_date) AS label, COUNT(*) AS value
       FROM donation_records
       WHERE completion_status = 'COMPLETED'
       GROUP BY strftime('%Y-%m', donation_date)
       ORDER BY label ASC`
    )
    .all() as Array<{ label: string; value: number }>;

  const campRegistrations = db
    .prepare(
      `SELECT c.title AS label, c.city, c.max_capacity AS capacity,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.id AND r.status != 'CANCELLED') AS registrations,
              (SELECT COUNT(*) FROM donation_records dr WHERE dr.camp_id = c.id AND dr.completion_status = 'COMPLETED') AS completed
       FROM donation_camps c
       ORDER BY registrations DESC, c.camp_date DESC
       LIMIT 8`
    )
    .all() as Array<{ label: string; city: string; capacity: number; registrations: number; completed: number }>;

  const organizerPerformance = db
    .prepare(
      `SELECT op.organization_name AS name, op.city, op.verification_status AS status,
              (SELECT COUNT(*) FROM donation_camps c WHERE c.organizer_id = op.user_id) AS camps,
              (SELECT COUNT(*) FROM camp_registrations r JOIN donation_camps c ON c.id = r.camp_id WHERE c.organizer_id = op.user_id) AS registrations,
              (SELECT COUNT(*) FROM donation_records dr JOIN donation_camps c ON c.id = dr.camp_id WHERE c.organizer_id = op.user_id AND dr.completion_status = 'COMPLETED') AS completed
       FROM organizer_profiles op
       ORDER BY completed DESC, camps DESC`
    )
    .all() as Array<{ name: string; city: string; status: string; camps: number; registrations: number; completed: number }>;

  const emergencyStats = db
    .prepare(`SELECT status AS label, COUNT(*) AS value FROM emergency_blood_requests GROUP BY status`)
    .all() as Array<{ label: string; value: number }>;

  res.json({
    bloodGroups,
    cityDonors,
    monthlyDonations,
    campRegistrations,
    organizerPerformance,
    emergencyStats,
  });
});

app.get('/api/admin/activity', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const action = cleanText(req.query.action, 80);
  const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
  const pageSize = 20;
  const where = action ? `WHERE action LIKE ?` : '';
  const params = action ? [`%${action.toUpperCase()}%`] : [];

  const total = Number((db.prepare(`SELECT COUNT(*) AS cnt FROM activity_history ${where}`).get(...params) as { cnt: number }).cnt);
  const rows = db
    .prepare(`SELECT id, actor_role, actor_name, action, entity_type, entity_id, details, created_at FROM activity_history ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize) as Array<Record<string, unknown>>;

  res.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      actorRole: r.actor_role ? String(r.actor_role) : null,
      actorName: String(r.actor_name),
      action: String(r.action),
      entityType: r.entity_type ? String(r.entity_type) : null,
      entityId: r.entity_id != null ? Number(r.entity_id) : null,
      details: r.details ? String(r.details) : null,
      createdAt: String(r.created_at),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

// Download clean source archive (excludes secrets, node_modules, and runtime database)
app.get('/api/download/project.zip', (_req, res) => {
  const baseDir = path.resolve(process.cwd(), 'downloads');
  const zipFile = path.resolve(baseDir, 'DonorCircle.zip');
  if (!zipFile.startsWith(baseDir + path.sep) || !fs.existsSync(zipFile)) {
    res.status(404).json({ error: 'Project archive is not available.' });
    return;
  }
  res.download(zipFile, 'DonorCircle.zip');
});

// JSON 404 for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Centralized error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

// ============================================================================
// VITE MIDDLEWARE (DEV) OR STATIC ASSETS (PROD)
// ============================================================================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`DonorCircle server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DonorCircle server:', err);
  process.exit(1);
});
