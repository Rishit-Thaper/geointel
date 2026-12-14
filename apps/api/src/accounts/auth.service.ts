import { createHash, randomBytes } from "node:crypto";
import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import jwt from "jsonwebtoken";
import { appConfig } from "../config";
import { DatabaseService } from "../database.service";
import { hashPassword, verifyPassword } from "./password";

const accessSeconds = 15 * 60;
const refreshSeconds = 7 * 24 * 60 * 60;
const tokenOptions = { issuer: "geointel", audience: "geointel-web" };
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const newRefresh = () => randomBytes(32).toString("base64url");

export interface Account {
  id: string;
  name: string;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async signup(email: string, name: string, password: string) {
    const {
      rows: [account],
    } = await this.db.query<Account>(
      "INSERT INTO accounts (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, email, name",
      [email, name, await hashPassword(password)],
    );
    if (!account) throw new ConflictException("Email is already registered");
    return account;
  }

  async login(email: string, password: string) {
    const {
      rows: [account],
    } = await this.db.query<Account & { password_hash: string }>(
      "SELECT id, email, name, password_hash FROM accounts WHERE email = $1",
      [email],
    );
    const valid = await verifyPassword(password, account?.password_hash);
    if (!account || !valid)
      throw new UnauthorizedException("Invalid email or password");
    const refresh = newRefresh();
    const expires = new Date(Date.now() + refreshSeconds * 1000);
    await this.db.query(
      `WITH family AS (
      INSERT INTO refresh_families (account_id, expires_at) VALUES ($1, $2) RETURNING id
    ) INSERT INTO refresh_tokens (hash, family_id) SELECT $3, id FROM family`,
      [account.id, expires, digest(refresh)],
    );
    return this.tokens(account.id, refresh, expires);
  }

  async refresh(token: string) {
    const hash = digest(token);
    const result = await this.db.transaction(async (client) => {
      const {
        rows: [family],
      } = await client.query<{
        id: string;
        account_id: string;
        expires_at: Date;
        revoked_at: Date | null;
      }>(
        `SELECT f.* FROM refresh_families f JOIN refresh_tokens t ON t.family_id = f.id
        WHERE t.hash = $1 FOR UPDATE OF f`,
        [hash],
      );
      if (
        !family ||
        family.revoked_at ||
        family.expires_at.getTime() <= Date.now()
      )
        return;
      const used = await client.query(
        "UPDATE refresh_tokens SET used_at = now() WHERE hash = $1 AND used_at IS NULL",
        [hash],
      );
      if (!used.rowCount) {
        await client.query(
          "UPDATE refresh_families SET revoked_at = now() WHERE id = $1",
          [family.id],
        );
        return;
      }
      const replacement = newRefresh();
      await client.query(
        "INSERT INTO refresh_tokens (hash, family_id) VALUES ($1, $2)",
        [digest(replacement), family.id],
      );
      return this.tokens(family.account_id, replacement, family.expires_at);
    });
    if (!result)
      throw new UnauthorizedException("Session expired. Sign in again.");
    return result;
  }

  async logout(token: string) {
    await this.db.query(
      `UPDATE refresh_families SET revoked_at = now()
      WHERE id = (SELECT family_id FROM refresh_tokens WHERE hash = $1) AND revoked_at IS NULL`,
      [digest(token)],
    );
  }

  accountId(token: string) {
    try {
      const claims = jwt.verify(token, appConfig.jwtSecret, {
        ...tokenOptions,
        algorithms: ["HS256"],
      });
      if (typeof claims !== "string" && claims.sub) return claims.sub;
    } catch {
      // Missing, expired and invalid credentials all receive the same response.
    }
    throw new UnauthorizedException("Sign in required");
  }

  async profile(id: string) {
    const {
      rows: [account],
    } = await this.db.query<Account>(
      "SELECT id, email, name FROM accounts WHERE id = $1",
      [id],
    );
    if (!account) throw new UnauthorizedException("Sign in required");
    return account;
  }

  private tokens(id: string, refresh: string, expires: Date) {
    const access = jwt.sign({}, appConfig.jwtSecret, {
      ...tokenOptions,
      subject: id,
      algorithm: "HS256",
      expiresIn: accessSeconds,
    });
    return { access, refresh, expires, accessMs: accessSeconds * 1000 };
  }
}
