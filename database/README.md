# DonorCircle — Database Layer (`database/`)

Complete **MySQL 8 / MySQL Workbench** database artifacts for **DonorCircle – Community Donation Camp Management System**.

## Directory Structure

| Folder / File | Purpose |
| --- | --- |
| `schema.sql` | Full 11-table MySQL 8 baseline schema (`BIGINT AUTO_INCREMENT` PKs, FKs, unique keys, indexes) |
| `sample-data.sql` | Safe local seed data using `<BCRYPT_HASH_PLACEHOLDER>` (zero plaintext passwords) |
| `tables/` | Modular table-by-table DDL breakdown (`01_users.sql` – `05_emergency_and_governance.sql`) |
| `indexes/` | Supplemental lookup and dashboard reporting composite indexes |
| `constraints/` | Domain `CHECK` constraints, FK integrity audits, and uniqueness verification queries |
| `views/` | Public PII-free views + Donor, Organizer, and Admin dashboard views |
| `procedures/` | Transactional stored procedures (`sp_register_donor_for_camp`, `sp_complete_donation`, emergency matching & expiry) |
| `triggers/` | Immutable `activity_history` triggers for camp status and donation recording |
| `queries/` | Parameterized query library for Donor, Organizer, and Admin endpoints |
| `seeds/` | Optional local dev scenario rows (registration, emergency response, complaint) |
| `validation/` | Post-import smoke tests verifying tables, views, routines, and triggers |
| `migrations/` | Versioned migration tracking (`schema_migrations`, `V001`, `V002`) |
| `docs/` | Mermaid ER diagram (`ER_DIAGRAM.md`) and backup/restore runbook (`BACKUP_AND_RESTORE.md`) |

## Recommended Execution Order
1. `schema.sql`
2. `indexes/01_lookup_indexes.sql`, `indexes/02_reporting_indexes.sql`
3. `constraints/01_check_constraints.sql`
4. `views/*.sql`
5. `procedures/*.sql` and `triggers/01_audit_and_status_triggers.sql`
6. `migrations/V001__initial_schema.sql` and `migrations/V002__views_and_indexes.sql`
7. `validation/01_smoke_tests.sql`

> **Security Note:** This folder contains zero live credentials, zero real donor PII, and zero plaintext passwords.
