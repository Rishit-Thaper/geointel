import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

loadEnv({ path: resolve(__dirname, "../../../.env") });

const rawPort = process.env.API_PORT ?? "4000";
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be an integer between 1 and 65535");
}

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is required. Copy .env.example to .env and set it.",
  );
}

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32) {
  throw new Error("JWT_SECRET must be at least 32 bytes");
}

const origin = new URL(process.env.APP_ORIGIN ?? "http://localhost:3000");
const redisUrl = process.env.REDIS_URL?.trim();
if (redisUrl && !/^rediss?:\/\//.test(redisUrl)) {
  throw new Error("REDIS_URL must start with redis:// or rediss://");
}
if (
  origin.protocol !== "https:" &&
  !(
    origin.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  )
) {
  throw new Error("APP_ORIGIN must use HTTPS outside localhost");
}

export const appConfig = {
  jwtSecret,
  origin: origin.origin,
  secureCookies: origin.protocol === "https:",
  port,
  databaseUrl: process.env.DATABASE_URL,
  redisUrl,
  redisPrefix: process.env.REDIS_PREFIX?.trim() || "geointel",
};
