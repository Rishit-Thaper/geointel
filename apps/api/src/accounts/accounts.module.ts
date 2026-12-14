import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database.module";
import { AccountsController } from "./accounts.controller";
import { AuthService } from "./auth.service";
import { AuthGuard } from "./http-auth";

@Module({
  imports: [DatabaseModule],
  controllers: [AccountsController],
  providers: [AuthGuard, AuthService],
  exports: [AuthGuard, AuthService],
})
export class AccountsModule {}
