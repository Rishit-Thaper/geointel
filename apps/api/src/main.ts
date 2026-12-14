import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";
import { appConfig } from "./config";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix("api");
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      request.get("origin") !== appConfig.origin
    ) {
      response.status(403).json({ message: "Untrusted request origin" });
      return;
    }
    next();
  });
  // 5,000 selected UUIDs exceed the default JSON limit.
  app.useBodyParser("json", { limit: "256kb" });
  app.enableShutdownHooks();
  await app.listen(appConfig.port, "127.0.0.1");
}

bootstrap().catch((error: unknown) => {
  console.error("Failed to start GeoIntel API", error);
  process.exitCode = 1;
});
