# DonorCircle — MySQL 8 Backup, Restore & Import Runbook

## Fresh Local Import (Windows PowerShell)

```powershell
# 1. Core 11-table schema
mysql -u root -p < database\schema.sql

# 2. Supplemental indexes & CHECK constraints
mysql -u root -p < database\indexes\01_lookup_indexes.sql
mysql -u root -p < database\indexes\02_reporting_indexes.sql
mysql -u root -p < database\constraints\01_check_constraints.sql

# 3. Dashboard & public views
Get-ChildItem database\views\*.sql | Sort-Object Name | ForEach-Object {
  Get-Content $_.FullName | mysql -u root -p donorcircle_db
}

# 4. Stored procedures & audit triggers
Get-ChildItem database\procedures\*.sql | Sort-Object Name | ForEach-Object {
  Get-Content $_.FullName | mysql -u root -p donorcircle_db
}
mysql -u root -p donorcircle_db < database\triggers\01_audit_and_status_triggers.sql

# 5. Track migrations
mysql -u root -p < database\migrations\V001__initial_schema.sql
mysql -u root -p < database\migrations\V002__views_and_indexes.sql

# 6. Verify with read-only smoke tests
mysql -u root -p < database\validation\01_smoke_tests.sql
```

## Full Database Backup

```powershell
mysqldump -u root -p --single-transaction --routines --triggers --events donorcircle_db > donorcircle_backup.sql
```

## Restore From Backup

```powershell
mysql -u root -p donorcircle_db < donorcircle_backup.sql
```

## Security Reminder
- Never commit `.sql` backups containing real donor PII or plaintext passwords.
- Always replace `<BCRYPT_HASH_PLACEHOLDER>` in `database/sample-data.sql` before seeding locally.
