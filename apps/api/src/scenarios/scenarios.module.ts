import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { AnalysisModule } from "../analysis/analysis.module";
import { DatabaseModule } from "../database.module";
import { EnterprisesModule } from "../enterprises/enterprises.module";
import { ScenariosController } from "./scenarios.controller";
import { ScenariosService } from "./scenarios.service";

@Module({
  imports: [AccountsModule, AnalysisModule, DatabaseModule, EnterprisesModule],
  controllers: [ScenariosController],
  providers: [ScenariosService],
})
export class ScenariosModule {}
