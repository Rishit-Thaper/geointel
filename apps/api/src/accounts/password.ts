import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(argon2);

function hash(password: string, salt: Buffer) {
  return derive("argon2id", {
    message: password,
    nonce: salt,
    memory: 19456,
    passes: 2,
    parallelism: 1,
    tagLength: 32,
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await hash(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored?: string) {
  const [salt, expected] = (
    stored ?? `${"00".repeat(16)}:${"00".repeat(32)}`
  ).split(":");
  const actual = await hash(password, Buffer.from(salt, "hex"));
  return (
    timingSafeEqual(actual, Buffer.from(expected, "hex")) && Boolean(stored)
  );
}
