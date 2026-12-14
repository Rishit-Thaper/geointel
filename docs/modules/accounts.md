# Accounts

`apps/api/src/accounts/` owns signup, password verification, JWT access, refresh rotation, and logout. `apps/web/app/workspace.tsx` provides the forms.

| Method | Route | Result |
|---|---|---|
| POST | `/api/auth/signup` | Creates an account using normalized email and an Argon2id password hash |
| POST | `/api/auth/login` | Sets a 15-minute JWT cookie and a refresh cookie |
| GET | `/api/auth/me` | Returns the signed-in account's ID, name and email |
| POST | `/api/auth/refresh` | Rotates the refresh token and sets a new JWT |
| POST | `/api/auth/logout` | Revokes the refresh family and clears the cookies |

The API stores only refresh token hashes. A login starts a family with a fixed seven-day expiry. Refresh locks that family in PostgreSQL, consumes the current token and inserts a replacement. Reusing a consumed token revokes the family. Logout does the same. An issued access token remains valid until expiry.

Cookies use HttpOnly and SameSite=Lax, with Secure enabled for HTTPS. All writes must carry the configured `APP_ORIGIN` as their Origin header. The browser retries once after refreshing and uses a browser lock where available to coordinate tabs.

Signup and login share an in-memory limit of 30 requests per minute across the single API process. This is a basic demo limit. Open the home page, create an account, reload and confirm you stay signed in, then sign out. Use a 15-character or longer password.

After signup, users without a membership can create an enterprise or ask an existing owner or admin to add their registered email. **Check for access** reloads membership and opens the workspace when access has been granted.
