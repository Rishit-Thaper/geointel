import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DatabaseService } from "./database.service";

@Controller()
export class HealthController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  @Get("live")
  live() {
    return { status: "ok" };
  }

  @Get("health")
  async check() {
    try {
      await this.database.check();
      return {
        status: "ok",
        database: "connected",
        postgis: "available",
      } as const;
    } catch {
      throw new ServiceUnavailableException("Database or PostGIS unavailable");
    }
  }
}
