import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, type SignedInRequest } from "../accounts/http-auth";
import { emailField, field, uuid } from "../validation";
import { EnterprisesService } from "./enterprises.service";

@Controller("enterprises")
@UseGuards(AuthGuard)
export class EnterprisesController {
  constructor(
    @Inject(EnterprisesService)
    private readonly enterprises: EnterprisesService,
  ) {}

  @Get()
  list(@Req() request: SignedInRequest) {
    return this.enterprises.list(request.accountId);
  }

  @Post()
  create(@Req() request: SignedInRequest, @Body() body: unknown) {
    return this.enterprises.create(
      request.accountId,
      field(body, "name", 1, 100),
    );
  }

  @Get(":id/members")
  members(@Req() request: SignedInRequest, @Param("id") id: string) {
    return this.enterprises.members(request.accountId, uuid(id));
  }

  @Patch(":id")
  @HttpCode(204)
  update(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.enterprises.update(
      request.accountId,
      uuid(id),
      field(body, "name", 1, 100),
    );
  }

  @Delete(":id")
  @HttpCode(204)
  delete(@Req() request: SignedInRequest, @Param("id") id: string) {
    return this.enterprises.delete(request.accountId, uuid(id));
  }

  @Patch(":id/members/:accountId")
  @HttpCode(204)
  updateMember(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("accountId") targetId: string,
    @Body() body: unknown,
  ) {
    return this.enterprises.updateMember(
      request.accountId,
      uuid(id),
      uuid(targetId),
      this.memberRole(body),
    );
  }

  @Post(":id/members")
  @HttpCode(204)
  add(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.enterprises.addMember(
      request.accountId,
      uuid(id),
      emailField(body),
      this.memberRole(body),
    );
  }

  private memberRole(body: unknown) {
    const role = field(body, "role", 1, 10);
    if (role !== "admin" && role !== "member")
      throw new BadRequestException("Invalid member role");
    return role;
  }

  @Delete(":id/members/:accountId")
  @HttpCode(204)
  remove(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("accountId") targetId: string,
  ) {
    return this.enterprises.removeMember(
      request.accountId,
      uuid(id),
      uuid(targetId),
    );
  }
}
