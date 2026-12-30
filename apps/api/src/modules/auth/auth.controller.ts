import { All, Controller, Req, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { toNodeHandler } from "better-auth/node";
import type { Request, Response } from "express";
import { Public } from "../../common/decorators/public.decorator";
import { AuthService } from "./auth.service";

/** Better Auth's own endpoints. They are outside `/api/v1` and are not part of our contract. */
@ApiExcludeController()
@Public()
@Controller("api/auth")
export class AuthController {
  private readonly handler;

  constructor({ auth }: AuthService) {
    this.handler = toNodeHandler(auth);
  }

  @All("*path")
  handle(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.handler(request, response);
  }
}
