import { baseConfig } from "@fesvebi/config/eslint";
import { globalIgnores } from "eslint/config";

// Workspaces have their own eslint.config.js and are linted through Turborepo.
export default [globalIgnores(["apps/", "packages/"]), ...baseConfig(import.meta.dirname)];
