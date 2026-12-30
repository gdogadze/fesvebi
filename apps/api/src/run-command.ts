import type { INestApplicationContext } from "@nestjs/common";
import { OperatorsService } from "./modules/auth/operators.service";

const USAGE = "Usage: pnpm --filter api cli operator:grant <email>";

/** Runs one command and returns the exit code. The output never repeats the email address. */
export async function runCommand(app: INestApplicationContext, args: string[]): Promise<number> {
  const [command, email, ...rest] = args;
  if (command !== "operator:grant" || !email || rest.length > 0) {
    console.error(USAGE);
    return 1;
  }
  if (!(await app.get(OperatorsService).grant(email))) {
    console.error("No user has this email address. They have to sign in on the site once first.");
    return 1;
  }
  console.log("The user is now an operator.");
  return 0;
}
