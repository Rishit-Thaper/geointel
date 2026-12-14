import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, type SignedInRequest } from "../accounts/http-auth";
import { field, uuid } from "../validation";
import { AnalysisService } from "./analysis.service";
import { AnalysisJobsService } from "./analysis-jobs.service";
import { parseSpatialCheck } from "./spatial-check";

@Controller("enterprises/:id/analysis")
@UseGuards(AuthGuard)
export class AnalysisController {
  constructor(
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
    @Inject(AnalysisJobsService) private readonly jobs: AnalysisJobsService,
  ) {}

  @Post("jobs")
  @HttpCode(202)
  submitJob(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { sourceId, targetId, check } = this.parseInput(body);
    return this.jobs.submit(
      request.accountId,
      uuid(id),
      sourceId,
      targetId,
      check,
    );
  }

  @Get("jobs/:jobId")
  job(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("jobId") jobId: string,
  ) {
    return this.jobs.status(request.accountId, uuid(id), uuid(jobId));
  }

  @Get("sessions")
  sessions(@Req() request: SignedInRequest, @Param("id") id: string) {
    return this.analysis.sessions(request.accountId, uuid(id));
  }

  @Get("sessions/:sessionId")
  session(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("sessionId") sessionId: string,
  ) {
    return this.analysis.session(request.accountId, uuid(id), uuid(sessionId));
  }

  @Post("sessions")
  save(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { sourceId, targetId, check } = this.parseInput(body);
    return this.analysis.save(
      request.accountId,
      uuid(id),
      sourceId,
      targetId,
      check,
      field(body, "name", 1, 100),
    );
  }

  @Post()
  @HttpCode(200)
  run(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { sourceId, targetId, check } = this.parseInput(body);
    return this.analysis.run(
      request.accountId,
      uuid(id),
      sourceId,
      targetId,
      check,
    );
  }

  @Post("report")
  @HttpCode(200)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="analysis-report.csv"')
  report(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { sourceId, targetId, check } = this.parseInput(body);
    return this.analysis.report(
      request.accountId,
      uuid(id),
      sourceId,
      targetId,
      check,
    );
  }

  private parseInput(body: unknown) {
    const sourceId = uuid(field(body, "sourceDatasetId", 36, 36)).toLowerCase();
    const targetId = uuid(field(body, "targetDatasetId", 36, 36)).toLowerCase();
    if (sourceId === targetId)
      throw new BadRequestException("Choose two different datasets");
    const operation = field(body, "operation", 1, 20);
    const check = parseSpatialCheck(operation, body);
    return { sourceId, targetId, check };
  }
}
