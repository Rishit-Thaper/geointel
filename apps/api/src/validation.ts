import { BadRequestException } from "@nestjs/common";

export function field(
  body: unknown,
  key: string,
  min: number,
  max: number,
  trim = true,
) {
  const raw =
    body && typeof body === "object" && key in body
      ? (body as Record<string, unknown>)[key]
      : undefined;
  const value = typeof raw === "string" && trim ? raw.trim() : raw;
  if (typeof value !== "string" || value.length < min || value.length > max) {
    throw new BadRequestException(
      `${key} must be between ${min} and ${max} characters`,
    );
  }
  return value;
}

export function emailField(body: unknown) {
  const email = field(body, "email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BadRequestException("Enter a valid email");
  }
  return email;
}

export function uuid(value: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new BadRequestException("Invalid ID");
  }
  return value;
}
