import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { DatabaseModule } from "../database.module";
import { EnterprisesController } from "./enterprises.controller";
import { EnterprisesService } from "./enterprises.service";

@Module({
  imports: [AccountsModule, DatabaseModule],
  controllers: [EnterprisesController],
  providers: [EnterprisesService],
  exports: [EnterprisesService],
})
export class EnterprisesModule {}
