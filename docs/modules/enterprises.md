# Enterprises

`apps/api/src/enterprises/` owns enterprise creation and lookup. `GET /api/enterprises` lists the current account's memberships. `POST /api/enterprises` creates the enterprise and its Owner membership in one SQL statement.

The Accounts guard verifies the access JWT. The service uses that account ID when querying PostgreSQL. Enterprise roles live in the membership table and are checked for the current request.

To verify, sign in with two separate accounts. Create an enterprise with one and confirm the other account sees an empty enterprise list until added.

The dashboard uses the enterprise ID in the URL. Refreshing keeps the current page open. Visiting the home page opens the most recently selected enterprise for the signed-in account or prompts for a name when the account has no active enterprises.

Owners can rename an enterprise with `PATCH /api/enterprises/:id` and delete it with `DELETE /api/enterprises/:id`. The Settings page asks for confirmation. The API records `deleted_at` and excludes the enterprise from lists. Membership, dataset, and analysis requests check that the enterprise is active before reading or writing data. Existing records are retained.
