import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { PoolClient } from "pg";
import { DatabaseService } from "../database.service";

type Role = "owner" | "admin" | "member";
export interface Enterprise {
  id: string;
  name: string;
  role: Role;
}
export interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
}

@Injectable()
export class EnterprisesService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(accountId: string) {
    return (
      await this.db.query<Enterprise>(
        `SELECT e.id, e.name, m.role
       FROM enterprises e JOIN enterprise_members m ON m.enterprise_id = e.id
       WHERE m.account_id = $1 AND e.deleted_at IS NULL ORDER BY e.name, e.id`,
        [accountId],
      )
    ).rows;
  }

  async create(accountId: string, name: string) {
    const {
      rows: [enterprise],
    } = await this.db.query<Enterprise>(
      `WITH new_enterprise AS (
      INSERT INTO enterprises (name) VALUES ($1) RETURNING id, name
    ), owner AS (
      INSERT INTO enterprise_members (enterprise_id, account_id, role)
      SELECT id, $2, 'owner' FROM new_enterprise RETURNING enterprise_id, role
    ) SELECT e.id, e.name, o.role FROM new_enterprise e JOIN owner o ON o.enterprise_id = e.id`,
      [name, accountId],
    );
    return enterprise;
  }

  async members(accountId: string, enterpriseId: string) {
    return this.db.transaction(async (client) => {
      await this.requireRole(client, accountId, enterpriseId);
      return (
        await client.query<Member>(
          `SELECT a.id, a.name, a.email, m.role
        FROM enterprise_members m JOIN accounts a ON a.id = m.account_id
        WHERE m.enterprise_id = $1 ORDER BY a.name, a.id`,
          [enterpriseId],
        )
      ).rows;
    });
  }

  update(accountId: string, enterpriseId: string, name: string) {
    return this.db.transaction(async (client) => {
      await this.requireOwner(client, accountId, enterpriseId);
      await client.query("UPDATE enterprises SET name = $2 WHERE id = $1", [
        enterpriseId,
        name,
      ]);
    });
  }

  delete(accountId: string, enterpriseId: string) {
    return this.db.transaction(async (client) => {
      await this.requireOwner(client, accountId, enterpriseId);
      await client.query(
        "UPDATE enterprises SET deleted_at = now() WHERE id = $1",
        [enterpriseId],
      );
    });
  }

  updateMember(
    accountId: string,
    enterpriseId: string,
    targetId: string,
    role: "admin" | "member",
  ) {
    return this.db.transaction(async (client) => {
      await this.requireOwner(client, accountId, enterpriseId);
      if (
        (await this.requireRole(client, targetId, enterpriseId)) === "owner"
      ) {
        throw new ForbiddenException("The owner role cannot be changed");
      }
      await client.query(
        "UPDATE enterprise_members SET role = $3 WHERE enterprise_id = $1 AND account_id = $2",
        [enterpriseId, targetId, role],
      );
    });
  }

  private async requireOwner(
    client: PoolClient,
    accountId: string,
    enterpriseId: string,
  ) {
    if (
      (await this.lockForManagement(client, accountId, enterpriseId)) !==
      "owner"
    ) {
      throw new ForbiddenException("Only the owner can do this");
    }
  }

  async addMember(
    accountId: string,
    enterpriseId: string,
    email: string,
    role: "admin" | "member",
  ) {
    return this.db.transaction(async (client) => {
      const actorRole = await this.lockForManagement(
        client,
        accountId,
        enterpriseId,
      );
      if (role === "admin" && actorRole !== "owner")
        throw new ForbiddenException("Only the owner can add admins");
      const {
        rows: [account],
      } = await client.query<{ id: string }>(
        "SELECT id FROM accounts WHERE email = $1",
        [email],
      );
      if (!account)
        throw new NotFoundException("No registered account with that email");
      const result = await client.query(
        `INSERT INTO enterprise_members (enterprise_id, account_id, role)
        VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [enterpriseId, account.id, role],
      );
      if (!result.rowCount)
        throw new ConflictException("Account is already a member");
    });
  }

  async removeMember(
    accountId: string,
    enterpriseId: string,
    targetId: string,
  ) {
    return this.db.transaction(async (client) => {
      const actor = await this.lockForManagement(
        client,
        accountId,
        enterpriseId,
      );
      const target = await this.requireRole(client, targetId, enterpriseId);
      if (target === "owner" || (target === "admin" && actor !== "owner")) {
        throw new ForbiddenException("You cannot remove this member");
      }
      await client.query(
        "DELETE FROM enterprise_members WHERE enterprise_id = $1 AND account_id = $2",
        [enterpriseId, targetId],
      );
    });
  }

  private async lockForManagement(
    client: PoolClient,
    accountId: string,
    enterpriseId: string,
  ) {
    // Serialize changes within an enterprise so permission checks see the latest committed roles.
    await client.query("SELECT id FROM enterprises WHERE id = $1 FOR UPDATE", [
      enterpriseId,
    ]);
    const role = await this.requireRole(client, accountId, enterpriseId);
    if (role === "member")
      throw new ForbiddenException(
        "Member management requires an owner or admin",
      );
    return role;
  }

  async requireRole(
    client: PoolClient,
    accountId: string,
    enterpriseId: string,
  ) {
    const enterprise = await client.query(
      "SELECT id FROM enterprises WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
      [enterpriseId],
    );
    if (!enterprise.rowCount)
      throw new NotFoundException("Enterprise or member not found");
    const {
      rows: [member],
    } = await client.query<{ role: Role }>(
      "SELECT role FROM enterprise_members WHERE enterprise_id = $1 AND account_id = $2 FOR SHARE",
      [enterpriseId, accountId],
    );
    if (!member) throw new NotFoundException("Enterprise or member not found");
    return member.role;
  }
}
