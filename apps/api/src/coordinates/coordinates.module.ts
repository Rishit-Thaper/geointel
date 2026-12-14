import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Module,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { AuthGuard, type SignedInRequest } from "../accounts/http-auth";
import { DatabaseModule } from "../database.module";
import { EnterprisesModule } from "../enterprises/enterprises.module";
import { uuid } from "../validation";
import { CoordinatesService } from "./coordinates.service";
import { siteIds, siteInput } from "./site-input";

@Controller("enterprises/:id/coordinate-sites")
@UseGuards(AuthGuard)
class CoordinatesController {
  constructor(
    @Inject(CoordinatesService) private readonly sites: CoordinatesService,
  ) {}

  @Get()
  list(@Req() request: SignedInRequest, @Param("id") id: string) {
    return this.sites.list(request.accountId, uuid(id));
  }

  @Post()
  save(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.sites.save(request.accountId, uuid(id), siteInput(body));
  }

  @Post("import")
  import(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const sites = (body as { sites?: unknown } | null)?.sites;
    if (!Array.isArray(sites) || sites.length < 1 || sites.length > 100)
      throw new BadRequestException("Import between 1 and 100 sites at a time");
    return this.sites.import(request.accountId, uuid(id), sites.map(siteInput));
  }

  @Post("analysis-dataset")
  snapshot(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.sites.snapshot(request.accountId, uuid(id), siteIds(body));
  }
}

@Module({
  imports: [AccountsModule, DatabaseModule, EnterprisesModule],
  controllers: [CoordinatesController],
  providers: [CoordinatesService],
})
export class CoordinatesModule {}
