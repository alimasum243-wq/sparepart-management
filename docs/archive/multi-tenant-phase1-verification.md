# Multi-Tenant Phase 1 — SQL verification

The companion SQL file is docs/multi-tenant-phase1-verification.sql. It contains read-only preflight and post-migration checks.

## Safe order

1. Before migration, run verification queries 1–2 and save the results.
2. Review server/migrations/030_multi_tenant_foundation.sql separately. It is not run by CI or this workflow.
3. If the Owner explicitly approves a production migration later, take a verified backup and schedule a maintenance window first.
4. After an approved migration, run verification queries 3–6. Do not merge the application change until Tenant #1, row counts, tenant assignment, and indexes are correct.

## Stop conditions

- Tenant ID 1 is not UMI-001 / Sparepart Kompor Hj. Umiyati.
- Existing users, sessions, or audit rows are missing or assigned to an unexpected tenant.
- The old username unique index remains, or the composite tenant_id + username unique index is absent.
- Duplicate tenant_id + username rows are returned.

The migration uses DEFAULT 1 to preserve existing inserts and existing Hj. Umiyati rows. It only adds tenant_id to users, auth_sessions, and audit_logs; it does not yet isolate the business-domain tables. Phase 1 is a foundation, not complete tenant data isolation.
