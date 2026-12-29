# DonorCircle — Entity Relationship Diagram

This diagram reflects all 11 relational tables defined in [`database/schema.sql`](../schema.sql) for MySQL 8.

```mermaid
erDiagram
    users ||--o| donor_profiles : "has donor profile"
    users ||--o| organizer_profiles : "has organizer profile"
    users ||--o{ organizer_profiles : "approves"
    users ||--o{ donation_camps : "organizes"
    users ||--o{ donation_camps : "reviews"
    donation_camps ||--o{ camp_registrations : "receives"
    users ||--o{ camp_registrations : "registers as donor"
    camp_registrations ||--o| donation_records : "produces verified record"
    donation_camps ||--o{ donation_records : "hosts"
    users ||--o{ donation_records : "donates"
    users ||--o{ donation_records : "records outcome"
    users ||--o{ emergency_blood_requests : "creates"
    users ||--o{ emergency_blood_requests : "verifies"
    emergency_blood_requests ||--o{ emergency_responses : "collects"
    users ||--o{ emergency_responses : "volunteers"
    users ||--o{ notifications : "receives"
    users ||--o{ complaints : "submits"
    users ||--o{ complaints : "handles"
    users ||--o{ activity_history : "acts"
```

## Key Integrity Notes
- `users.email` and `users.mobile_number` are strictly unique.
- `camp_registrations` enforces `(camp_id, donor_id)` uniqueness to block duplicate bookings.
- `donation_records.registration_id` is unique (1:1 verified outcome per registration).
- `emergency_responses` enforces `(request_id, donor_id)` uniqueness.
- Public views (`vw_public_camp_summary`, `vw_public_emergency_requests`) exclude private donor PII.
