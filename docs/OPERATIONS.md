# KaamSetu Operations, Incident Playbooks & Release Readiness

Reference: `docs/KaamSetu.pdf` Sections 19, 22 (Issues #104, #114–116, #119, #121), and Appendix A.

## 1. Environments & Secret Management
- Maintain separate `development`, `staging`, and `production` environments with distinct `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and external provider keys.
- Never commit `.env` or live provider credentials; inject via managed secrets store (e.g., cloud secret manager / CI secrets).
- Replace `OTP_PROVIDER=mock`, `PUSH_PROVIDER=mock`, `STORAGE_PROVIDER=mock`, and `GEOCODING_PROVIDER=mock` with production adapters before public launch.

## 2. Deployment & Zero-Downtime Release Procedure (Issue #119)
1. **CI Gate**: Ensure `prisma validate`, `lint`, `typecheck`, `test`, and `build` pass.
2. **Database Backup**: Take a pre-release `pg_dump` snapshot (`scripts/backup-restore-drill.sh` / `.ps1`).
3. **Controlled Migration**: Run `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma` against staging first, then production. Keep schema changes additive/backward-compatible during rolling deploys.
4. **API & Web Independent Deploy**:
   - Deploy `apps/api` and verify `GET /api/v1/health` and `GET /api/v1/ready` return `200`.
   - Deploy `apps/web` pointing to `NEXT_PUBLIC_API_BASE_URL`.
5. **Rollback**: Revert container/release image to previous healthy revision; restore DB snapshot only if a destructive migration occurred.

## 3. Backup & Restore Objectives (Issue #115)
- **Automated Schedule**: Daily full `pg_dump` + WAL/point-in-time recovery (managed PostgreSQL).
- **Target RPO**: ≤ 15 minutes (with WAL archiving) / ≤ 24 hours (logical dump baseline).
- **Target RTO**: ≤ 60 minutes.
- **Restore Drill**: Run `scripts/backup-restore-drill.ps1` / `.sh` periodically and confirm scratch-DB `pg_restore` succeeds and row counts match.

## 4. Incident Response Playbooks
- **OTP Outage or Provider Cost/Behavior Change (Issues #114, #121)**:
  - Check structured logs (redacted) for `OTP_PROVIDER` failures and DLT template errors.
  - Check `otp_challenges` creation spikes per IP/mobile; tighten `OTP_MAX_REQUESTS_PER_WINDOW` / `OTP_RESEND_COOLDOWN_SECONDS` via env config without code deploy.
  - Swap `OtpProvider` implementation behind `OTP_PROVIDER` token to fallback SMS provider.
- **Notification Queue Stall / Dead-Letter Spike (Issue #116)**:
  - Inspect Redis connectivity and BullMQ `kaamsetu-notifications` queue depth.
  - Query `SELECT count(*) FROM notifications WHERE delivery_status = 'DEAD_LETTER';` — in-app inbox remains authoritative so users still see updates at `/notifications`.
- **Admin Account Compromise (Issue #104)**:
  - Revoke all sessions in DB (`UPDATE sessions SET revoked_at = NOW() WHERE user_id = '<admin_id>'`), suspend account (`status = 'SUSPENDED'`), rotate `mfa_secret_enc`, and inspect `audit_logs` for actor actions.
- **Abusive Listing Spike**:
  - Suspend offending `businesses` (`POST /admin/businesses/:id/decision` `SUSPEND`), pause/close listings, and review `GET /admin/reports` sorted by severity/SLA.

## 5. Appendix A — Release Readiness Checklist
| Item | Status | Notes |
|---|---|---|
| Yeola Taluka boundary & village/locality dataset verified & imported | **Pending Pilot Data** | Importer `apps/api/scripts/import-service-area.ts` ready; currently using clearly labelled `PLACEHOLDER_*` records. |
| Pilot group of businesses verified | **Pending Pilot** | Verification workflow & queue implemented (`BusinessesService`). |
| Marathi worker & owner journeys reviewed by native local users | **Pending Field Review** | All `mr`/`hi` strings marked `needsNativeReview: true`; 100% i18n key parity verified. |
| All job listings require payment type, rate & unit | **Ready (Code/DB)** | Enforced by Zod DTOs, `JobsService`, and PostgreSQL `CHECK (rate_amount > 0)`. |
| Duplicate applications & over-capacity acceptance prevented at DB level | **Ready (Code/DB)** | `UNIQUE(job_id, worker_id)`, `CHECK(accepted_count <= worker_count)`, `FOR UPDATE` transaction + tests passing. |
| Worker phone numbers & exact addresses never publicly exposed | **Ready (Code)** | Enforced in DTOs & consent-gated `GET /applications/:id/contact` + tests passing. |
| Report/block, complaint handling & admin audit features operational | **Ready (Code)** | `ReportsModule`, `UserBlock`, `AuditService` + tests passing. |
| OTP, maps, push & storage providers tested in production-like conditions | **Mocked in Dev** | Clean interfaces implemented; live Indian DLT/FCM/S3/Mappls integration pending provider keys. |
| Backup restore, outage response & rollback procedures rehearsed | **Runbook Ready** | `scripts/backup-restore-drill.*` & `OPERATIONS.md` created; live production rehearsal pending staging setup. |
| Legal/privacy review & user-facing terms/consent text complete | **Draft Ready** | Plain-language `/privacy` & Mobile `PrivacyModal` implemented; legal counsel review pending. |
