# Organizations

Status: PLANNED. Phase 0 design only.

## 1. Module overview

Organizations are the data-isolation boundary. Membership connects a global user to a role within one organization; a user may belong to several.

## 2. Responsibilities

Own organization onboarding/settings/membership, role policy and last-owner invariant. Other modules own resources but must accept a verified organization context.

## 3. Architecture

Proposed NestJS organization service and guards with composite-scoped repositories. Frontend tenant switch resets remote cache; worker reloads membership when performing queued user actions.

## 4. File structure

Planned apps/api/src/modules/organizations/, packages/backend-core/src/organizations/ and web onboarding/settings routes; no code exists.

## 5. Code execution flow

See [onboarding sequence](../data-flows/ORGANIZATION_ONBOARDING_FLOW.md). Authenticate → validate name/slug → transaction insert organization+OWNER+audit → return selected organization.

## 6. Data flow

Client orgId is untrusted selection, not proof of access. Session identity plus membership lookup gives allowed operations; responses expose only that tenant.

## 7. Database interactions

organizations, organization_members, users, audit_logs. Unique (org,user), normalized unique slug. Lock organization row to serialize last-owner mutations; preserve creator references after membership removal.

## 8. API contracts

[API inventory](../API_SPECIFICATION.md) covers create/list/read/settings/members. Admin can manage analyst/viewer membership but not grant owner/admin; owner settings require OWNER.

## 9. Frontend integration

Organization selector loads memberships; member editor reflects server role matrix. Disable optimistic role escalation; surface stale/conflicting last-owner edits.

## 10. Error handling and edge cases

Duplicate slug/member = 409; foreign resource = 404; forbidden role = 403; owner removal conflict = 409. No invitation email system is implied.

## 11. Security considerations

Explicit scoped SELECT and writes plus composite foreign keys. RLS deferred with known risk. Never trust organization from queue payload without reloading durable job context.

## 12. Testing

Planned actual DB tests: cross-tenant references/reads, admin escalation, concurrent last-owner changes, onboarding rollback. Not executed.

## 13. Architectural decisions and trade-offs

[Tenant ADR](../adr/0012-enforce-tenant-and-version-consistency.md) favors explicit scope and database association guards; no claim that UUIDs or FKs authorize reads.

## 14. Knowledge transfer summary

Interview: why composite FKs? They reject a layer pointing to another tenant version even if both UUIDs are valid. Why lock org row? Concurrent owner changes otherwise independently pass checks.

## 15. Hands-on verification

After Phase 2 create two users/orgs, try foreign IDs on every route expecting 404/403, inspect scoped memberships and audit rows. Attempt concurrent removal of final owners; one must fail. No runtime available now.
