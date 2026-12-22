export default {
  "*.{ts,tsx,js,mjs,cjs}": [
    "eslint --flag v10_config_lookup_from_file --fix --max-warnings 0 --no-warn-ignored",
    "prettier --write",
  ],
  "*.{json,yaml,yml,css}": "prettier --write",
};
