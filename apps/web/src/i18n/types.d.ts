import type messages from "../../messages/ka.json";

declare module "next-intl" {
  interface AppConfig {
    Locale: "ka";
    Messages: typeof messages;
  }
}
