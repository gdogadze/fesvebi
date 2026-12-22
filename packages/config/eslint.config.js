import { globalIgnores } from "eslint/config";
import { baseConfig } from "./eslint/index.js";

export default [globalIgnores(["test/fixtures/"]), ...baseConfig(import.meta.dirname)];
