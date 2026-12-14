import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { AuthGuard, type SignedInRequest } from "../accounts/http-auth";
import { uuid } from "../validation";
import { DatasetsService } from "./datasets.service";
import { maxUploadBytes } from "./parse-dataset";
import {
  type ReferenceLayerMetadata,
  referenceMetadata,
} from "./reference-layer";

type DatasetFile = { originalname: string; buffer: Buffer };

@Controller("enterprises/:id/datasets")
@UseGuards(AuthGuard)
export class DatasetsController {
  constructor(
    @Inject(DatasetsService) private readonly datasets: DatasetsService,
  ) {}

  @Get()
  list(@Req() request: SignedInRequest, @Param("id") id: string) {
    return this.datasets.list(request.accountId, uuid(id));
  }

  @Post()
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: maxUploadBytes, files: 1, fields: 0 },
    }),
  )
  upload(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @UploadedFile() file?: DatasetFile,
  ) {
    return this.saveFile(request, id, file);
  }

  @Post("reference-layers")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: {
        fileSize: maxUploadBytes,
        files: 1,
        fields: 3,
        fieldSize: 2048,
      },
    }),
  )
  uploadReference(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Body() body: unknown,
    @UploadedFile() file?: DatasetFile,
  ) {
    return this.saveFile(request, id, file, referenceMetadata(body));
  }

  @Patch(":datasetId/reference")
  updateReference(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("datasetId") datasetId: string,
    @Body() body: unknown,
  ) {
    return this.datasets.updateReference(
      request.accountId,
      uuid(id),
      uuid(datasetId),
      referenceMetadata(body),
    );
  }

  private saveFile(
    request: SignedInRequest,
    id: string,
    file?: DatasetFile,
    reference?: ReferenceLayerMetadata,
  ) {
    if (!file?.buffer.length)
      throw new BadRequestException("Choose a nonempty CSV or GeoJSON file");
    const name = file.originalname.trim();
    if (!name || name.length > 255 || name.includes("\0"))
      throw new BadRequestException("Invalid filename");
    const extension = name.split(".").pop()?.toLowerCase();
    if (extension !== "csv" && extension !== "geojson") {
      throw new BadRequestException("Use a .csv or .geojson file");
    }
    return this.datasets.upload(
      request.accountId,
      uuid(id),
      name,
      extension,
      file.buffer,
      reference,
    );
  }

  @Get(":datasetId/features")
  features(
    @Req() request: SignedInRequest,
    @Param("id") id: string,
    @Param("datasetId") datasetId: string,
  ) {
    return this.datasets.features(request.accountId, uuid(id), uuid(datasetId));
  }
}
