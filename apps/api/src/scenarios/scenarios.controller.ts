import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, type SignedInRequest } from "../accounts/http-auth";
import { parseSpatialCheck } from "../analysis/spatial-check";
import { field, uuid } from "../validation";
import { ScenariosService } from "./scenarios.service";

@Controller("enterprises/:id/scenarios")
@UseGuards(AuthGuard)
export class ScenariosController {
  constructor(
    @Inject(ScenariosService) private readonly scenarios: ScenariosService,
  ) {}

  @Get()
  list(@Req() request: SignedInRequest, @Param("id") id: string) {
    return this.scenarios.list(request.accountId, uuid(id));
  }

  @Post()
  create(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.scenarios.create(
      request.accountId,
      uuid(id),
      uuid(field(body, "datasetId", 36, 36)),
      field(body, "name", 1, 100),
    );
  }

  @Get(":scenarioId/features")
  points(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("scenarioId") scenarioId: string,
  ) {
    return this.scenarios.points(request.accountId, uuid(id), uuid(scenarioId));
  }

  @Patch(":scenarioId/features/:featureId")
  @HttpCode(204)
  move(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("scenarioId") scenarioId: string,
    @Param("featureId") featureId: string,
    @Body() body: unknown,
  ) {
    const point = body as
      | { longitude?: unknown; latitude?: unknown }
      | undefined;
    const longitude = point?.longitude;
    const latitude = point?.latitude;
    if (
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      Math.abs(longitude) > 180 ||
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      Math.abs(latitude) > 90
    ) {
      throw new BadRequestException(
        "Enter a longitude from −180 to 180 and a latitude from −90 to 90",
      );
    }
    return this.scenarios.move(
      request.accountId,
      uuid(id),
      uuid(scenarioId),
      uuid(featureId),
      longitude,
      latitude,
    );
  }

  @Post(":scenarioId/compare")
  @HttpCode(200)
  compare(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("scenarioId") scenarioId: string,
    @Body() body: unknown,
  ) {
    const targetId = uuid(field(body, "targetDatasetId", 36, 36)).toLowerCase();
    return this.scenarios.compare(
      request.accountId,
      uuid(id),
      uuid(scenarioId),
      targetId,
      parseSpatialCheck(field(body, "operation", 1, 20), body),
    );
  }

  @Get(":scenarioId/export/:format")
  async download(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("scenarioId") scenarioId: string,
    @Param("format") format: string,
  ) {
    if (format !== "csv" && format !== "geojson")
      throw new BadRequestException("Choose CSV or GeoJSON");
    const key = uuid(scenarioId);
    const content = await this.scenarios.export(
      request.accountId,
      uuid(id),
      key,
      format,
    );
    return new StreamableFile(Buffer.from(content), {
      type:
        format === "csv" ? "text/csv; charset=utf-8" : "application/geo+json",
      disposition: `attachment; filename="scenario-${key}.${format}"`,
    });
  }
}
