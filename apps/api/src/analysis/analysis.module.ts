import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { DatabaseModule } from "../database.module";
import { EnterprisesModule } from "../enterprises/enterprises.module";
import { AnalysisController } from "./analysis.controller";
import { AnalysisService } from "./analysis.service";

@Module({
  imports: [AccountsModule, DatabaseModule, EnterprisesModule],
  controllers: [AnalysisController],
  providers: [AnalysisService],
  exports: [AnalysisService],
})
export class AnalysisModule {}
