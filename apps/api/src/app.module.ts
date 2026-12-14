import { Module } from "@nestjs/common";
import { AccountsModule } from "./accounts/accounts.module";
import { AnalysisModule } from "./analysis/analysis.module";
import { CoordinatesModule } from "./coordinates/coordinates.module";
import { DatabaseModule } from "./database.module";
import { DatasetsModule } from "./datasets/datasets.module";
import { EnterprisesModule } from "./enterprises/enterprises.module";
import { HealthController } from "./health.controller";
import { ScenariosModule } from "./scenarios/scenarios.module";

@Module({
  imports: [
    DatabaseModule,
    AccountsModule,
    EnterprisesModule,
    DatasetsModule,
    AnalysisModule,
    CoordinatesModule,
    ScenariosModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
