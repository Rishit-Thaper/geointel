import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { appConfig } from "../config";
import { AuthService } from "./auth.service";

export type SignedInRequest = Request & { accountId: string };

export function cookie(request: Request, name: string) {
  const prefix = `${name}=`;
  return (
    request.headers.cookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix))
      ?.slice(prefix.length) ?? ""
  );
}

const options = {
  httpOnly: true,
  secure: appConfig.secureCookies,
  sameSite: "lax" as const,
};
const refreshPath = "/api/auth";

export function setAuthCookies(
  response: Response,
  tokens: {
    access: string;
    refresh: string;
    accessMs: number;
    expires: Date;
  },
) {
  response.cookie("geo_access", tokens.access, {
    ...options,
    path: "/api",
    maxAge: tokens.accessMs,
  });
  response.cookie("geo_refresh", tokens.refresh, {
    ...options,
    path: refreshPath,
    expires: tokens.expires,
  });
}

export function clearAuthCookies(response: Response) {
  response.clearCookie("geo_access", { ...options, path: "/api" });
  response.clearCookie("geo_refresh", { ...options, path: refreshPath });
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SignedInRequest>();
    request.accountId = this.auth.accountId(cookie(request, "geo_access"));
    return true;
  }
}
