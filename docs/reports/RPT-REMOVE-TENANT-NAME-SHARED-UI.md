# Shared UI tenant identity removal

## Scope
- Removed tenant business-name rendering from the authenticated sidebar identity area.
- Removed tenant business-name badge from the authenticated topbar.
- Kept role identity (for example, Pemilik Usaha / Sales) and all tenant authorization logic unchanged.
- Added a client contract regression test ensuring the shared authenticated UI does not render tenant business names.

## Files
- `client/src/components/Sidebar.tsx`
- `client/src/App.tsx`
- `client/test/auth-routing-tenant-contract.test.ts`

## Data and migration safety
- No production database, tenant record, user, transaction, migration, or secret was changed.
- Historical migrations and archived verification artifacts were left untouched.
- This is a UI privacy mitigation; it does not by itself prove backend tenant isolation or remove historical names from immutable migration/documentation records.

## Validation
- CI validation is expected from the pull request checks.
- No local test/build or production deployment is claimed.
