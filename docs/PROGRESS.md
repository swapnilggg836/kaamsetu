# KaamSetu Engineering Progress & Redesign Phases

Current phase: **Phase 6 — Translations, Mobile Layout & Full Testing** (**Completed**; ready for final sign-off).

## Redesign & Cleanup Phase Status

| Phase   | Scope                                                                                                                                                                                                  | Status        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| Phase 0 | Audit existing codebase: Done / Partly Done / Missing / To Be Removed                                                                                                                                  | **Approved**  |
| Phase 1 | 3 roles (`WORKER`, `BUSINESS_OWNER`, `ADMIN`), drop payments/assignments/staff/shortlist, 18+ age check, 30-day charts & admin villages API, dev demo seed (`1/5/10/20/25`), security & capacity tests | **Completed** |
| Phase 2 | Shared design components (`public/images`, navy+yellow wave header) & all 12 public pages + public footer                                                                                              | **Completed** |
| Phase 3 | Worker screens (dashboard, setup, find work, job details, apply success, applications, saved jobs, notifications, profile, help) + mobile bottom bar                                                   | **Completed** |
| Phase 4 | Shop Owner screens (dashboard + 4 KPI cards, post/edit job, my jobs, applicants review + Call/WhatsApp contact, shop profile & verification, notifications)                                            | **Completed** |
| Phase 5 | Admin panel (dark navy sidebar + mobile tabs, 4 stat cards, 30-day SVG trend chart, pending actions, Users, Shops, Verification, Jobs, Categories, Villages CRUD, Complaints, Audit Logs)              | **Completed** |
| Phase 6 | Translations (`mr`/`hi`/`en` native review list), 320px+ mobile layout, full E2E & RBAC testing                                                                                                        | **Completed** |

## What Is Mocked or Pending External / Pilot Action

- **Mocked Providers** (behind interfaces in `apps/api/src/providers/`): `MockOtpProvider`, `MockPushProvider`, `MockStorageProvider`, `MockGeocodingProvider` — swap via DI for Indian DLT SMS, FCM, S3/R2, and Google/Mappls in production.
- **Placeholder Data & Native/Legal Review**:
  - `YEOLA_TALUKA` `service_areas` / `villages` use `PLACEHOLDER_*` records until verified government/census data is imported via `apps/api/scripts/import-service-area.ts`.
  - Marathi (`mr`) and Hindi (`hi`) strings (and `/privacy` plain-language notices) remain marked `needsNativeReview=true` and are catalogued in [TRANSLATION_REVIEW.md](TRANSLATION_REVIEW.md) for native-speaker & legal sign-off.
- **Operational & Field Prerequisites** (documented in `docs/OPERATIONS.md`):
  - Running `scripts/backup-restore-drill.*` and `scripts/check-search-query-plan.sql` against live staging PostgreSQL, plus physical Android field testing in Yeola Taluka.

---

## 125-Item Issue Register Status (Section 22, Pages 20–26)

### A. Worker Login and Onboarding (1–12)

| #   | Anticipated Problem                        | Phase | Status      | Implementation Notes                                                                                                                    |
| --- | ------------------------------------------ | ----- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Worker does not have an email address      | 1     | **Handled** | Mobile OTP primary login (`POST /auth/otp/request`, `verify`); email optional/unused.                                                   |
| 2   | OTP SMS is delayed                         | 1     | **Partial** | Resend countdown + cooldown (`OTP_RESEND_COOLDOWN_SECONDS`) implemented in API/Web; live SMS delivery monitoring pending live provider. |
| 3   | OTP never arrives                          | 1     | **Partial** | Resend + E.164 normalization implemented; alternate SMS routing pending live provider.                                                  |
| 4   | Worker enters an incorrect mobile number   | 1     | **Handled** | Confirmation step before OTP send in `apps/web` & `apps/mobile`.                                                                        |
| 5   | Worker enters the wrong OTP repeatedly     | 1     | **Handled** | Attempt counter (`OTP_MAX_ATTEMPTS`), lockout (`OTP_ATTEMPTS_EXCEEDED`), expiry enforced in `AuthService`.                              |
| 6   | The same mobile number is registered twice | 1     | **Handled** | Canonical `+91` E.164 normalization + DB `UNIQUE(mobile)` routes to existing account.                                                   |
| 7   | Worker cannot read long instructions       | 5     | **Handled** | Short Marathi UI copy, 100% i18n key parity test, and interactive simple/voice guidance card in Mobile app.                             |
| 8   | Worker selects the wrong language          | 1     | **Handled** | Visible language switch (`mr`/`hi`/`en`) in Web navbar and Mobile header + `PATCH /me`.                                                 |
| 9   | Worker has no smartphone or needs help     | 4     | **Handled** | `POST /admin/workers/assisted-registration` registers profile & sends OTP without exposing OTP to staff.                                |
| 10  | Worker changes or loses their SIM          | 1     | **Partial** | `POST /auth/recovery/request` + `PATCH /admin/recovery-requests/:id` implemented; full support UI in Phase 4.                           |
| 11  | Worker closes the app during signup        | 5     | **Handled** | `offlineStore` persists `signupDraft` in AsyncStorage and resumes without duplicating account.                                          |
| 12  | Worker is unsure whether signup succeeded  | 1/5   | **Handled** | Dedicated `CONFIRMED` signup completion screen (`stepCompleteTitle`) + clear CTA.                                                       |

### B. Worker Profile and Skills (13–22)

| #   | Anticipated Problem                          | Phase | Status      | Implementation Notes                                                                  |
| --- | -------------------------------------------- | ----- | ----------- | ------------------------------------------------------------------------------------- |
| 13  | Worker does not have a profile photo         | 2     | **Handled** | `photoKey` optional in `WorkersService` + `POST /me/photo/upload-url`.                |
| 14  | Worker has no formal education certificate   | 2     | **Handled** | No education/resume fields anywhere in worker registration or profile API/UI.         |
| 15  | Worker has several skills                    | 2     | **Handled** | Multi-select `skillCategoryIds` synced in `worker_skills` (`PUT /me/worker-profile`). |
| 16  | Worker cannot find their skill in the list   | 1/2   | **Handled** | `POST /category-requests` + admin review workflow.                                    |
| 17  | Worker is new and has no experience          | 2     | **Handled** | Explicit `FRESHER` / `EXPERIENCED` option in `WorkersService` & Mobile UI.            |
| 18  | Worker does not know how to describe a skill | 2     | **Handled** | Localized labels/descriptions loaded dynamically from `/categories`.                  |
| 19  | Worker availability changes                  | 2     | **Handled** | Updatable `availabilityStatus` (`AVAILABLE`/`BUSY`/`INACTIVE`).                       |
| 20  | Worker enters an incorrect village           | 2     | **Handled** | Yeola village picker & editable `villageId` validated on server.                      |
| 21  | Worker wants to hide personal details        | 2     | **Handled** | `WorkersService` & `/me` mask phone and never publish exact address.                  |
| 22  | Worker account contains outdated information | 2     | **Handled** | `lastReviewedAt` updated on profile save + simple edit flow.                          |

### C. Job Search and Discovery (23–36)

| #   | Anticipated Problem                                | Phase | Status      | Implementation Notes                                                                |
| --- | -------------------------------------------------- | ----- | ----------- | ----------------------------------------------------------------------------------- |
| 23  | Worker misspells a search term                     | 2     | **Handled** | `pg_trgm` `similarity()` matching in `JobsService.searchJobs`.                      |
| 24  | Worker searches in Marathi while job is in English | 2     | **Handled** | `category_translations` + `search_synonyms` expansion in `searchJobs`.              |
| 25  | Worker searches in Hindi                           | 2     | **Handled** | Hindi translations, village names & synonym expansion in `searchJobs`.              |
| 26  | Worker enters only part of a word                  | 2     | **Handled** | Prefix/substring `ILIKE` + trigram ranking in `searchJobs`.                         |
| 27  | Search returns unrelated jobs                      | 2     | **Handled** | Title & similarity weighted above descriptions + deterministic sort.                |
| 28  | No jobs exist in the selected village              | 2     | **Handled** | Empty state + `nearbySuggestions` across other Yeola localities.                    |
| 29  | Worker cannot understand filters                   | 2     | **Handled** | Localized filters + one-tap `resetFilters` in `/jobs` & mobile.                     |
| 30  | Expired jobs appear in results                     | 2     | **Handled** | Server-enforced `status='ACTIVE'` & `(deadline_at IS NULL OR deadline_at > NOW())`. |
| 31  | Search is slow on weak internet                    | 2     | **Handled** | GIN FTS + trigram indexes, pagination, debounced search.                            |
| 32  | Worker wants to search by shop/business name       | 2     | **Handled** | `businesses.name` included in search SQL + trigram similarity.                      |
| 33  | GPS permission is denied                           | 1/2   | **Handled** | Manual Yeola village selection works without GPS.                                   |
| 34  | Worker needs to compare payment types              | 2     | **Handled** | Consistent `rateAmount` + `paymentUnit` + `paymentType` on cards.                   |
| 35  | Worker wants only work they can do from home       | 2     | **Handled** | Explicit `workMode` filter (`ONSITE`/`REMOTE`/`HYBRID`).                            |
| 36  | Worker cannot tell which job is newest or urgent   | 2     | **Handled** | Clearly labeled `publishedAt` and `deadlineAt` without misleading badges.           |

### D. Business Owner Registration and Verification (37–49)

| #   | Anticipated Problem                       | Phase | Status      | Implementation Notes                                                                           |
| --- | ----------------------------------------- | ----- | ----------- | ---------------------------------------------------------------------------------------------- |
| 37  | Owner does not have an email address      | 1     | **Handled** | Mobile OTP auth works for `BUSINESS_OWNER` without email.                                      |
| 38  | Owner enters an incorrect business name   | 2     | **Handled** | Editable via `PATCH /businesses/:id`; post-verify edits flagged `POST_VERIFICATION_NAME_EDIT`. |
| 39  | Owner selects the wrong business category | 2     | **Handled** | Post-verify category edits reset `verificationStatus` to `PENDING` + flag review.              |
| 40  | Required subcategory is missing           | 1/2   | **Handled** | `POST /category-requests` & admin review APIs.                                                 |
| 41  | Owner does not have GST registration      | 2     | **Handled** | `gstNumber` optional (`gstRequired=false`).                                                    |
| 42  | Business address is incomplete            | 2     | **Handled** | Required `villageId` + `addressLine`; admin `REQUEST_CORRECTION` flow.                         |
| 43  | Map pin is inaccurate                     | 2     | **Handled** | Optional `lat`/`lng`; manual Yeola village selection + admin review.                           |
| 44  | Duplicate business profiles are created   | 2     | **Handled** | Duplicate name/village/phone detection flags `POSSIBLE_DUPLICATE` + `duplicateOfId`.           |
| 45  | Fake business attempts registration       | 2     | **Handled** | Verification gate, `riskFlags`, `SUSPEND` decision & audit trail.                              |
| 46  | Verification takes too long               | 2     | **Handled** | Pending guidance badge + prioritized admin verification queue.                                 |
| 47  | Owner relocates the business              | 2     | **Handled** | `PATCH /businesses/:id/locations/:locationId` resets branch verification to `PENDING`.         |
| 48  | Owner has multiple branches               | 2     | **Handled** | Separate `business_locations` endpoints + jobs scoped to branch.                               |
| 49  | Owner cannot upload a business photo      | 2     | **Handled** | Photo optional + signed upload URL (`POST /businesses/:id/photo/upload-url`).                  |

### E. Job Posting and Management (50–63)

| #     | Anticipated Problem                                                                     | Phase | Status      | Implementation Notes                                                                                                                                                    |
| ----- | --------------------------------------------------------------------------------------- | ----- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 50–63 | Job fields, checks, duplicate warning, risk flags, versioning, pause/close, auto-expiry | 2     | **Handled** | `JobsService` enforces all fields, positive checks, date order, duplicate warning, risk flags, `JobRevision` versioning, pause/resume/close, and `expireOverdueJobs()`. |

### F. Applications and Decisions (64–74)

| #   | Anticipated Problem                                | Phase | Status      | Implementation Notes                                                                                            |
| --- | -------------------------------------------------- | ----- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| 64  | Worker applies twice to the same job               | 3     | **Handled** | DB `UNIQUE(job_id, worker_id)` + `applyToJob` returns existing state without duplicate insert.                  |
| 65  | Owner does not receive an application alert        | 3     | **Handled** | Persisted in-app notification + BullMQ retryable push dispatch.                                                 |
| 66  | Worker is unsure whether application was submitted | 3     | **Handled** | Immediate confirmation banner + `GET /me/applications` authoritative status screen.                             |
| 67  | Owner receives too many applications               | 3     | **Handled** | `GET /businesses/:id/applications` with job/status filters, sort & safe summary.                                |
| 68  | Owner accepts more workers than available          | 3     | **Handled** | `SELECT ... FOR UPDATE` inside Prisma transaction + `CHECK(accepted_count <= worker_count)` + concurrency test. |
| 69  | Owner rejects the wrong applicant accidentally     | 3     | **Handled** | UI confirmation prompt + `POST /admin/applications/:id/correction` with audit trail.                            |
| 70  | Worker applies after job closure                   | 3     | **Handled** | Server validates `ACTIVE` status & `deadlineAt` on submission.                                                  |
| 71  | Worker wants to withdraw                           | 3     | **Handled** | `POST /applications/:id/withdraw` allowed pre-assignment + atomically restores capacity if accepted.            |
| 72  | Owner never responds                               | 3     | **Handled** | `pendingDurationHours` computed on owner application list.                                                      |
| 73  | Owner cancels after accepting a worker             | 3     | **Handled** | `CANCEL_ACCEPTANCE` decision records reason, notifies worker, restores capacity & audits.                       |
| 74  | Owner needs to shortlist before accepting          | 3     | **Handled** | `SHORTLIST` decision (`SHORTLISTED`) separate from `ACCEPTED`.                                                  |

### G. Communication and Notifications (75–84)

| #   | Anticipated Problem                           | Phase | Status      | Implementation Notes                                                                                                 |
| --- | --------------------------------------------- | ----- | ----------- | -------------------------------------------------------------------------------------------------------------------- |
| 75  | Worker does not use WhatsApp                  | 3     | **Handled** | `GET /applications/:id/contact` provides `telUri` phone fallback alongside WhatsApp.                                 |
| 76  | Owner has no WhatsApp installed               | 3     | **Handled** | Phone call & copy-number fallback always offered when consented.                                                     |
| 77  | Contact number is incorrect                   | 3/4   | **Handled** | Owner updates contact (`PATCH /businesses/:id`); `CONTACT_INVALID` report supported via `POST /reports`.             |
| 78  | Worker receives unwanted calls/messages       | 3     | **Handled** | Contact strictly gated on `ACCEPTED` + mutual consent; `POST /users/:id/block` enforced.                             |
| 79  | Push notification is missed                   | 3     | **Handled** | Authoritative persisted `notifications` inbox (`GET /me/notifications`).                                             |
| 80  | User goes offline during an action            | 3/5   | **Handled** | `offline-queue` deduplicates by `Idempotency-Key`, queues offline mutations in AsyncStorage, and syncs on reconnect. |
| 81  | Work instructions are difficult to understand | 5     | **Handled** | Short structured copy, category tiles, guidance toggle & `instructionAudioKey` field ready.                          |
| 82  | User cannot open a WhatsApp deep link         | 3     | **Handled** | Displays permitted phone number + one-tap Copy Number fallback.                                                      |
| 83  | Notifications are duplicated                  | 3     | **Handled** | `UNIQUE(event_id)` deduplication verified by unit test.                                                              |
| 84  | User wants to control alerts                  | 3     | **Handled** | `GET/PATCH /me/notification-preferences` + device token lifecycle endpoints.                                         |

### H. Work Assignment & Payment Scope Update (Redesigned Scope)

> Per current project specification, work assignments, wage/payment ledgers, `BUSINESS_STAFF`, `SHORTLIST`, and `SUPER_ADMIN` were cleanly removed in Phase 1. Jobs only display pay rates (`rateAmount` + `paymentUnit`), and roles are strictly `WORKER`, `BUSINESS_OWNER`, and `ADMIN`.

### I. Admin, Category and Moderation Management (96–106)

| #   | Anticipated Problem                            | Phase | Status      | Implementation Notes                                                                                   |
| --- | ---------------------------------------------- | ----- | ----------- | ------------------------------------------------------------------------------------------------------ |
| 96  | Admin creates duplicate categories             | 1     | **Handled** | Normalized name + slug uniqueness enforced in `CategoriesService` + SQL index.                         |
| 97  | Admin deletes a category used by existing jobs | 1     | **Handled** | Soft-retire only (`PATCH /admin/categories/:id` sets `isActive=false, retiredAt`); no delete endpoint. |
| 98  | A required category is missing                 | 1     | **Handled** | `POST /category-requests`, `GET/PATCH /admin/category-requests` implemented.                           |
| 99  | Search synonyms are inconsistent               | 1     | **Handled** | Centralized `search_synonyms` table + `/admin/synonyms` API.                                           |
| 100 | A legitimate business is falsely blocked       | 4     | **Handled** | `POST /businesses/:id/appeal` + `REINSTATE` decision with audit log.                                   |
| 101 | A complaint is not handled                     | 4     | **Handled** | `ReportsService` queue prioritized by severity & `slaDueAt` + resolution notes.                        |
| 102 | Admin action cannot be traced                  | 1     | **Handled** | Immutable `audit_logs` written via `AuditService` + `GET /admin/audit-logs`.                           |
| 103 | Verification queue becomes too large           | 2     | **Handled** | `listVerificationQueue` prioritizes risk-flagged & oldest pending submissions.                         |
| 104 | Admin account is compromised                   | 1     | **Handled** | TOTP MFA (`@RequireMfa()`), session revocation on logout/refresh reuse, least privilege.               |
| 105 | Admin role alignment                           | 1     | **Handled** | Consolidated single `ADMIN` role enforced by `RolesGuard` + `@RequireMfa()`.                           |
| 106 | Category deactivation breaks job search        | 1/6   | **Handled** | `listCategories` separates active vs retired while historical jobs preserve FK references.             |

### J. Technical, Security and Production Operations (107–125)

| #   | Anticipated Problem                               | Phase | Status                           | Implementation Notes                                                                                                                         |
| --- | ------------------------------------------------- | ----- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 107 | App performs poorly on older Android phones       | 5     | **Handled**                      | Memoized `JobCard` + `FlatList` (`initialNumToRender`, `removeClippedSubviews`), zero heavy animations.                                      |
| 108 | Internet connection is slow or unstable           | 5     | **Handled**                      | 10s request timeouts, cached categories/villages, small paginated payloads (`limit: 15`), `OfflineBanner`.                                   |
| 109 | Client retries create duplicate records           | 1     | **Handled**                      | `IdempotencyInterceptor` + `idempotency_keys` table + DB uniqueness constraints.                                                             |
| 110 | Database search becomes slow                      | 6     | **Handled (SQL/Indexes)**        | GIN `tsvector` + `pg_trgm` indexes in `0001_init` + `scripts/check-search-query-plan.sql` for live `EXPLAIN ANALYZE`.                        |
| 111 | Private user data is exposed in an API response   | 1/6   | **Handled**                      | Masked mobile, redacted structured logs (`redactSensitive`), and strict DTOs verified by tests.                                              |
| 112 | User changes an ID to access another owner's job  | 2/6   | **Handled**                      | `BusinessesService.assertBusinessAccess` & `AssignmentsService.assertParticipantAccess` verified by IDOR tests.                              |
| 113 | Unauthorized user reaches admin functions         | 1/6   | **Handled**                      | `JwtAuthGuard` + `RolesGuard` + `@RequireMfa()` verified by HTTP RBAC tests.                                                                 |
| 114 | OTP endpoint is attacked or abused                | 1/6   | **Handled**                      | Cooldown, mobile/IP window limits, `RateLimitMiddleware` (`429`), max-attempt lockout & non-enumeration.                                     |
| 115 | Database backup exists but cannot be restored     | 6     | **Handled (Script/Runbook)**     | `scripts/backup-restore-drill.ps1` / `.sh` + `docs/OPERATIONS.md` RPO/RTO runbook ready for live DB drill.                                   |
| 116 | Notification queue stops processing               | 3     | **Handled**                      | BullMQ exponential backoff retries + `FAILED` → `DEAD_LETTER` state on exhausted attempts.                                                   |
| 117 | Worker requests account deletion                  | 4     | **Handled**                      | `POST /me/deletion-request` sets `DELETION_REQUESTED`, revokes sessions & audits.                                                            |
| 118 | GPS permission is denied or inaccurate            | 1     | **Handled**                      | Manual Yeola village selection works without GPS.                                                                                            |
| 119 | Production deployment causes downtime             | 1/6   | **Handled (Runbook/CI)**         | CI checks, `/health` & `/ready` probes, `prisma migrate deploy` & rollback runbook in `docs/OPERATIONS.md`.                                  |
| 120 | Legal/privacy text is not understood by users     | 5     | **Handled (Draft)**              | Plain-language Marathi/Hindi/English `/privacy` page + Mobile `PrivacyModal` (marked for legal & native review).                             |
| 121 | Third-party OTP provider changes pricing/delivery | 1/6   | **Handled (Interface/Playbook)** | `OtpProvider` interface isolates provider; failover playbook in `docs/OPERATIONS.md`.                                                        |
| 122 | User uploads image containing sensitive info      | 2/6   | **Handled (Validation/UI)**      | MIME/size/filename path-traversal validation (`security-hardening.spec.ts`) + UI warning (`uploadIdWarning`); AV scan optional at S3 bucket. |
| 123 | Job listing is copied or impersonated             | 2     | **Handled**                      | Duplicate active job & duplicate business checks + risk flags.                                                                               |
| 124 | User cannot understand why application rejected   | 3     | **Handled**                      | Neutral explanation (`neutralRejectedNote` / optional `decisionNotePublic`) displayed without private notes.                                 |
| 125 | Search results show job outside launch area       | 1/2   | **Handled**                      | `ServiceAreaService` + `JobsService.searchJobs` SQL both enforce `YEOLA_TALUKA`.                                                             |
