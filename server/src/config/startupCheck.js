// Imported (for its effect) by server.js right after the environment is loaded and before anything
// else starts. Production refuses to run with a wrong setting; development only warns.
import { logger } from "./logger.js";
import { validateEnv } from "./env.js";

const { errors, warnings, production } = validateEnv(process.env);

for (const message of warnings) logger.warn({ setting: "env" }, message);

if (errors.length > 0) {
  for (const message of errors) {
    if (production) logger.fatal({ setting: "env" }, message);
    else logger.warn({ setting: "env" }, `${message} (this would stop a production start)`);
  }
  if (production) {
    logger.fatal(`Refusing to start: ${errors.length} setting problem${errors.length === 1 ? "" : "s"} (see above)`);
    process.exit(1);
  }
}
