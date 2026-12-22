import { getRequestConfig } from "next-intl/server";
import messages from "../../messages/ka.json";

export default getRequestConfig(() => ({
  locale: "ka",
  timeZone: "Asia/Tbilisi",
  messages,
}));
