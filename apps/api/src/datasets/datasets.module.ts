import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { DatabaseModule } from "../database.module";
import { EnterprisesModule } from "../enterprises/enterprises.module";
import { DatasetsController } from "./datasets.controller";
import { DatasetsService } from "./datasets.service";

@Module({
  imports: [AccountsModule, DatabaseModule, EnterprisesModule],
  controllers: [DatasetsController],
  providers: [DatasetsService],
})
export class DatasetsModule {}
