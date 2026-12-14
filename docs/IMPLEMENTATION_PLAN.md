# Implementation plan

1. **Foundation:** Next.js, NestJS, PostGIS migration, local commands, health check, lint, typecheck, and build. Done when both apps build and the health endpoint reports the configured database accurately.
2. **Accounts and enterprises:** email/password login, JWT access tokens, rotating refresh tokens, enterprise membership and Owner/Admin/Member authorization. Done when cross-enterprise requests are rejected by the API.
3. **Datasets and map:** point CSV and area GeoJSON import, validation, synthetic demo data, map layers, and feature inspection. Done when members can upload and inspect datasets with useful validation errors.
4. **Analysis:** reusable intersection and proximity operations. Demonstrate flood/restricted-area intersection, airport proximity, and maintenance coverage. Done when map highlights match PostGIS results.
5. **Scenarios and exports:** proposed point moves, before/after analysis, and complete CSV/GeoJSON export. Done when original features remain unchanged and export reflects proposed changes.
6. **Finish:** focused tests, loading and error states, clear setup and demo instructions. Done when a new developer can run the full workflow from the README.

All six phases are implemented. See the [README](../README.md) for the demo and verification commands.

Document each implemented module under `docs/modules/` as code is built. Use real tests and actual command results; do not mark future functionality as complete.
