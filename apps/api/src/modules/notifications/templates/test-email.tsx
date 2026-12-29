import { Link, Text } from "react-email";
import type { EmailTemplate } from ".";
import { EmailLayout } from "./layout";
import { palette } from "./palette";

const TITLE = "სატესტო წერილი";

/** Checks the transport and the layout. No feature sends it. */
export const testEmail: EmailTemplate<{ link: string }> = {
  subject: () => TITLE,
  body: ({ link }) => (
    <EmailLayout title={TITLE}>
      <Text style={{ margin: 0, fontSize: "inherit", lineHeight: "inherit" }}>
        თუ ამ წერილს ხედავ, ელფოსტის გაგზავნა მუშაობს.{" "}
        <Link href={link} style={{ color: palette.beet, textDecoration: "underline" }}>
          საიტის გახსნა
        </Link>
      </Text>
    </EmailLayout>
  ),
};
