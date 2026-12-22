import { apiBoundaries, baseConfig } from "@fesvebi/config/eslint";

export default [...baseConfig(import.meta.dirname), ...apiBoundaries(import.meta.dirname)];
