# Members

Membership is implemented alongside enterprise queries in `apps/api/src/enterprises/`.

- `GET /api/enterprises/:id/members` lists members for users who belong to that enterprise.
- `POST /api/enterprises/:id/members` adds an existing account by email with an initial role.
- `DELETE /api/enterprises/:id/members/:accountId` removes a membership.

Owners can add and remove Admins and Members. Admins can add and remove Members. Members can view the roster. Owner removal and transfer are outside this phase.

The API checks the caller's membership in PostgreSQL. A caller outside the enterprise gets 404. A member without management permission gets 403. Membership changes lock the enterprise row before checking the actor's role, so changes for that enterprise are serialized.

To verify, try listing a different enterprise's members, add an existing account, then remove it and confirm the account loses access on its next request.

The dashboard lists members on the Enterprise Management → Members tab. Owners can change an existing Member or Admin role with `PATCH /api/enterprises/:id/members/:accountId`. An Admin can add or remove Members. The Owner membership is protected from removal or role changes.
