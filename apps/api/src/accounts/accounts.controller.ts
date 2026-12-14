import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { emailField, field } from "../validation";
import { AuthService } from "./auth.service";
import {
  AuthGuard,
  clearAuthCookies,
  cookie,
  type SignedInRequest,
  setAuthCookies,
} from "./http-auth";

@Controller("auth")
export class AccountsController {
  private attempts = 0;
  private windowEnds = 0;

  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post("signup")
  signup(@Body() body: unknown) {
    this.limitPasswordRequests();
    return this.auth.signup(
      emailField(body),
      field(body, "name", 1, 100),
      field(body, "password", 15, 128, false),
    );
  }

  @Post("login")
  @HttpCode(204)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.limitPasswordRequests();
    setAuthCookies(
      response,
      await this.auth.login(
        emailField(body),
        field(body, "password", 1, 128, false),
      ),
    );
  }

  @Post("refresh")
  @HttpCode(204)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    setAuthCookies(
      response,
      await this.auth.refresh(cookie(request, "geo_refresh")),
    );
  }

  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(cookie(request, "geo_refresh"));
    clearAuthCookies(response);
  }

  @Get("me")
  @UseGuards(AuthGuard)
  profile(@Req() request: SignedInRequest) {
    return this.auth.profile(request.accountId);
  }

  private limitPasswordRequests() {
    const now = Date.now();
    if (now >= this.windowEnds) {
      this.windowEnds = now + 60_000;
      this.attempts = 0;
    }
    if (this.attempts >= 30)
      throw new HttpException("Too many attempts. Try again in a minute.", 429);
    this.attempts += 1;
  }
}
