# Proposed API specification

Status: DESIGN ONLY. No route or DTO exists. This Phase 0 contract inventory fixes conventions and key examples; executable OpenAPI and complete endpoint examples are phase acceptance requirements, not claimed deliverables today.

## Common contract
Prefix `/api/v1`. Auth uses the cookie and CSRF strategy in [security](SECURITY.md). Tenant resources live under `/organizations/{orgId}`; aliases without organization scope are not proposed. `orgId` and all resource IDs are UUIDs. `R` below means any current member, `W` OWNER/ADMIN/ANALYST, `M` OWNER/ADMIN with grant limits, `O` OWNER. No frontend role alone grants access.

JSON response: `{ "data": ..., "meta": { "requestId": "..." } }`; lists additionally return `meta.nextCursor` (null at end). Limits default 100, maximum 1000; opaque cursor binds org/resource/filter/sort/snapshot and is validated, not trusted SQL. Feature pages use stable feature UUID order; scenario revision is required. Map reads require a bbox `[west,south,east,north]`, zoom and bounded limit; wrapped viewports split into two requests. Reject invalid bbox/extents. Filter AST permits typed eq/in/range/exists and bounded conjunctions; property names/values remain parameters. No raw SQL or arbitrary MapLibre expressions. Datetimes are ISO 8601 UTC; large bigint counts use decimal strings consistently in OpenAPI.

Errors: `{ "error": { "code": "REVISION_CONFLICT", "message": "Scenario changed; reload before saving.", "details": { "currentRevision": 4 } }, "meta": { "requestId": "..." } }`. Common errors: 400 malformed input, 401 unauthenticated/expired/inactive, 403 role/CSRF, 404 missing or foreign resource, 409 state/concurrency/idempotency conflict, 413 limits, 415 format, 422 semantic validation, 429 rate limit, 503 unavailable dependency. Never return raw SQL, paths or credentials. Trace correlation survives worker/Python boundaries.

Creation returns 201, job submission 202, retrieval/update 200, deletion/logout 204. Archive DELETE does not physically purge history. Background status includes phase, progress, attempts, timestamps and bounded structured error; no fake percentage when unknown. Mutation routes marked `K` require `Idempotency-Key: UUID`: persist a canonical request hash with the resulting resource, return previous response for same key/body, 409 for mismatched reuse. Guarantee scoped to organization and endpoint/resource, retained with the resource. Upload, analysis, revision and export submissions use K.

## Identity and organizations
All paths below are relative to `/api/v1`; no background work unless listed.

| Method/path | Purpose / auth | Request → result | Entities / route-specific errors |
| --- | --- | --- | --- |
| POST /auth/register | Registration enabled; exact Origin | email,password,fullName,industry? → user + account status (201); activation policy determines whether login permitted | users; 409 duplicate; 403 closed registration |
| POST /auth/login | Public, rate-limited, Origin | email,password → user + Set-Cookie | users,auth_sessions; generic 401 |
| GET /auth/csrf | Session | no body → csrfToken | auth_sessions; 401 |
| POST /auth/logout | Session+CSRF | no body → 204, clear cookie | auth_sessions |
| GET /users/me | Session | no body → profile including isActive | users |
| PATCH /users/me | Session+CSRF | fullName?,industry?,avatarUrl? → profile | users; 422 invalid URL; email changes deferred until verification policy |
| POST /users/me/password | Session+CSRF, reauthentication | currentPassword,newPassword → 204, revoke sessions | users,auth_sessions; 401 bad current password |
| GET /organizations | Session | cursor,limit → memberships/organizations | organizations,organization_members |
| POST /organizations | Active session+CSRF | name,slug,industry,description? → organization + OWNER membership | organizations,organization_members,audit_logs; 409 slug |
| GET /organizations/{orgId} | R | no body → org | organizations |
| PATCH /organizations/{orgId} | O | name?,industry?,description? → org | organizations,audit_logs |
| GET /organizations/{orgId}/members | R | cursor,limit → member names, organization roles and permitted contact fields | organization_members,users |
| POST /organizations/{orgId}/members | M | email,role → membership | organization_members,users,audit_logs; 404 unavailable account; 409 member exists |
| PATCH /organizations/{orgId}/members/{memberId} | M with grant limits | role → membership | organization_members,audit_logs; 409 last owner |
| DELETE /organizations/{orgId}/members/{memberId} | M with grant limits | no body → 204 | organization_members,audit_logs; 409 last owner |

User activation is an operator-admin procedure planned for Phase 2, not an undocumented public tenant-admin endpoint. Organization switching is selecting an authorized org route and clearing tenant query cache, not granting a new session role. Account-wide recovery/email delivery is deliberately unresolved in product requirements.

## Tenant route inventory
Paths below are relative to `/api/v1/organizations/{orgId}`. All mutations need CSRF. Each list supports the common cursor contract; item reads return 404 when not in the org.

| Method/path | Permission / purpose | Parameters/body → response | Tables / jobs / special errors |
| --- | --- | --- | --- |
| GET /workspaces | R list projects | cursor,limit → workspace[] | workspaces |
| POST /workspaces | W create | name,description?,mapConfig? → workspace | workspaces,audit_logs |
| GET /workspaces/{id} | R restore state | id → workspace + ordered layers | workspaces,workspace_layers |
| PATCH /workspaces/{id} | W save | expectedVersion,name?,mapConfig? → workspace | workspaces,audit_logs; 409 stale |
| DELETE /workspaces/{id} | M archive | id → 204 | workspaces,audit_logs |
| POST /workspaces/{id}/layers | W attach READY version | datasetVersionId,name?,style?,filters? → layer | layers,versions; 409 not READY |
| PATCH /workspaces/{id}/layers/{layerId} | W style/filter | expectedWorkspaceVersion,visible?,opacity/style?,filters?,name? → layer | layers,workspaces; 409 stale |
| PUT /workspaces/{id}/layer-order | W reorder atomically | expectedWorkspaceVersion,layerIds[] → ordered layers | layers,workspaces; 422 incomplete/duplicate IDs |
| DELETE /workspaces/{id}/layers/{layerId} | W remove display config | expectedWorkspaceVersion → 204 | layers,workspaces; 409 stale |
| GET /datasets | R catalog | cursor,limit,category?,archived? → datasets | datasets |
| POST /datasets | W create metadata | name,category,description? → dataset | datasets,audit_logs |
| GET /datasets/{id} | R inspect | id → dataset with version summaries | datasets,dataset_versions |
| PATCH /datasets/{id} | W edit metadata | name?,category?,description? → dataset | datasets,audit_logs |
| DELETE /datasets/{id} | M archive | id → 204 | datasets,audit_logs; source bytes retained |
| POST /datasets/{id}/versions | W K upload | multipart file,sourceCrs,csvMapping? → version + job (202) | versions,processing_jobs,outbox,audit; INGEST; 413/415/422 |
| GET /datasets/{id}/versions | R history | cursor,limit → versions | dataset_versions |
| GET /dataset-versions/{id} | R preview metadata | id → metadata,bounds,count,status,diagnostics | versions,jobs |
| GET /dataset-versions/{id}/features | R bounded map/preview | bbox?,cursor,limit,filter? → FeatureCollection + meta | features,versions; 409 not READY; map calls require bbox |
| GET /jobs/{id} | R processing history | id → status,attemptHistory,progress | processing_jobs |
| POST /jobs/{id}/retry | M retry failed job | no body → job (202) | jobs,versions,outbox,audit; INGEST; 409 not retryable |
| POST /analysis | W K submit | workspaceId,sourceVersionId,targetVersionId?,scenarioId?,scenarioRevision?,operation,parameters → run (202) | runs,outbox,audit; ANALYSE; 409 not READY; 422 operation/input mismatch |
| GET /analysis | R history | workspaceId?,cursor,limit → runs | analysis_runs |
| GET /analysis/{id} | R run/result summary | id → status,inputs,summary,engineMetadata | analysis_runs |
| GET /analysis/{id}/results | R results map/table | bbox?,matched?,cursor,limit → result rows | analysis_results; 409 not complete |
| POST /scenarios | W create from READY base | workspaceId,baseDatasetVersionId,name,description? → scenario revision 0 | scenarios,revisions,audit; 409 not READY |
| GET /scenarios | R list | workspaceId?,cursor,limit → scenarios | scenarios |
| GET /scenarios/{id} | R inspect | id → base/head metadata | scenarios |
| DELETE /scenarios/{id} | M archive | id → 204 | scenarios,audit |
| GET /scenarios/{id}/revisions | R history | cursor,limit → immutable revisions | scenario_revisions |
| POST /scenarios/{id}/revisions | W K atomic save | expectedRevision,message?,changes[] → new revision | revisions,changes,scenarios,audit; 409 conflict; 422 geometry/provenance |
| GET /scenarios/{id}/features | R effective snapshot | revision,bbox?,cursor,limit,filter? → FeatureCollection + revision | features,changes; 404 revision |
| POST /scenarios/{id}/validate-location | W drag-end preview | expectedRevision,featureKey,proposedPoint,targetVersionIds[],operations[] → modeled flags/input IDs | features,changes,versions; PostGIS query, no persisted run; 409 stale |
| POST /exports | R K create file | source discriminated union,format,filters? → exportJob (202) | export_jobs,outbox,audit; EXPORT; 409 incomplete source |
| GET /exports/{id} | R poll | id → status,size,rowCount,expiry | export_jobs |
| GET /exports/{id}/download | R authorized stream | id → attachment CSV/GeoJSON | export_jobs,audit; 409 unfinished; 410 expired |
| GET /audit-logs | M history | cursor,limit,action?,from?,to? → events | audit_logs |

Layer changes increment workspace lock_version. Dataset correction is a new upload/version. Scenario reset/restore uses revision changes, not deletion of history. Intelligence/reporting-specific route schemas are deferred to Phases 8–9; current analysis primitives are the foundation, not pretend implemented reports.

## Concrete examples (proposed, not executed)
`<org>`, `<version>` and similar placeholders below stand for real UUIDs; these examples are not runnable before implementation.

```http
POST /api/v1/auth/login
Origin: https://<configured-tailnet-host>
Content-Type: application/json

{"email":"analyst@example.test","password":"<user-entered-secret>"}
```
Response 200: `{"data":{"id":"<user>","fullName":"Demo Analyst","isActive":true},"meta":{"requestId":"<request>"}}`; raw session token appears only as the secure cookie.

Onboarding request `POST /organizations {"name":"Synthetic Energy","slug":"synthetic-energy","industry":"renewable-energy"}` returns 201 `data:{id:"<org>",role:"OWNER"}` and creates org+membership+audit in one transaction.

Upload multipart includes `file=synthetic-assets.csv`, `sourceCrs=EPSG:4326`, `csvMapping={"x":"longitude","y":"latitude"}` and Idempotency-Key. Response 202: `data:{datasetVersionId:"<version>",jobId:"<job>",status:"UPLOADED"}`. Later poll may be QUEUED/PROCESSING/READY; upload acceptance is not readiness. Reused upload key compares source checksum plus normalized options.

```json
{
  "workspaceId": "<workspace>",
  "sourceVersionId": "<assets-version>",
  "targetVersionId": "<flood-version>",
  "scenarioId": "<scenario>",
  "scenarioRevision": 3,
  "operation": "INTERSECTION",
  "parameters": {"boundaryPolicy": "INTERSECTS"}
}
```
POST /analysis returns 202 `data:{id:"<run>",status:"QUEUED",scenarioRevision:3}`. After completion, summary has counts, input IDs and operation metadata. PROXIMITY requires distanceMetres; CONTAINMENT accepts COVERS (default) or STRICT_CONTAINS; BUFFER takes source only and positive bounded distanceMetres; AGGREGATION requires polygon target and explicit overlap policy `COUNT_ALL_COVERS`. Unsupported operation fields are rejected.

```json
{
  "expectedRevision": 3,
  "message": "Propose relocation outside known modeled flood zone",
  "changes": [{
    "featureKey": "<base-feature>",
    "sourceFeatureId": "<base-feature>",
    "changeType": "UPDATE",
    "proposedGeometry": {"type": "Point", "coordinates": [77.61, 12.96]},
    "proposedProperties": {"name": "Synthetic asset 01"}
  }]
}
```
POST /scenarios/{id}/revisions with Idempotency-Key returns 201 `data:{scenarioId:"<scenario>",revision:4,parentRevision:3}`. Same key/body returns that revision; stale expectedRevision with a new key returns 409. Existing analysis at revision 3 stays unchanged. Validate-location returns `insideKnownFloodZone:false` plus `assessment:"Additional assessment required"` and exact target IDs, not a claim of safety.

POST /exports body `{"source":{"kind":"SCENARIO","datasetVersionId":"<base>","scenarioId":"<scenario>","revision":4},"format":"CSV","filters":{}}` returns 202 `data:{id:"<export>",status:"QUEUED"}`. Full export merges unchanged/modified/created rows and excludes DELETE; original coordinates are optionally separate provenance columns, while longitude/latitude contain effective geometry.

## Internal Python contract v1
Internal `POST /internal/v1/ingestions/{jobId}/attempts/{attemptToken}`: worker service auth and job-scoped capability; body `{organizationId,datasetVersionId,storageKey,sourceSha256,format,sourceCrs,csvMapping,limits}`. IDs/keys must match committed job context. Python runs the bounded attempt under a held, cancellable request with worker heartbeats; it must not acknowledge success and launch an in-memory background task. Deployment timeouts must allow the configured maximum duration. If connection/lease expires, fence it and retry; a late handler cannot publish.

Success 200 `{jobId,attemptToken,status:"STAGED",featureCount,bounds,propertySchema,warnings,parserVersion,crsTransform}`. Validation 422 `{code:"INVALID_COORDINATE",row:17,field:"latitude",reason:"outside supported range",totalErrors:1,errors:[...]}` with bounded diagnostics. Never echo complete sensitive rows. 409 stale attempt; 401/403 invalid service capability; 503 transient dependency. Python reports progress to its scoped staging/job interface; worker is sole finalizer. Contract fixtures must verify TypeScript/Pydantic agreement before Phase 4 acceptance.

## Health and future contract completeness
Internal services expose `/health/live` and `/health/ready` in Phase 1. Liveness tests process responsiveness, readiness dependencies; worker uses heartbeat/check command rather than a public port. Public health is minimal and never reveals secrets/database details. API OpenAPI is available only to authorized development/operators under a reviewed route. Every implemented endpoint must add concrete DTO bounds, per-route error examples, database effects, job type and verified example responses here/generated OpenAPI before its module is marked VERIFIED.
