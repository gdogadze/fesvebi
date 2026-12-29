import type { PropsWithChildren } from "react";
import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Row,
  Section,
  Text,
} from "react-email";
import { logo } from "./logo";
import { palette } from "./palette";

const FONT_URL = "https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;700&display=swap";
const LOGO_SIZE = 34;

/** Frame of every email. Sizes follow docs/design/README.md. */
export function EmailLayout({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <Html lang="ka">
      <Head>
        <title>{title}</title>
        {/* Clients that block web fonts use the fallback below. */}
        <link rel="stylesheet" href={FONT_URL} />
      </Head>
      <Body
        lang="ka"
        style={{
          margin: 0,
          backgroundColor: palette.white,
          color: palette.soil,
          fontFamily: "'Google Sans', system-ui, sans-serif",
          fontSize: 17,
          lineHeight: 1.6,
        }}
      >
        <Container style={{ maxWidth: 560, padding: 24 }}>
          <Section>
            <Row>
              <Column style={{ width: LOGO_SIZE + 10 }}>
                <Img
                  src={`cid:${logo.cid}`}
                  alt=""
                  width={LOGO_SIZE}
                  height={LOGO_SIZE}
                  style={{ borderRadius: 8 }}
                />
              </Column>
              <Column style={{ fontSize: 24, fontWeight: 700 }}>ფესვები</Column>
            </Row>
          </Section>
          <Heading as="h1" style={{ margin: "32px 0 16px", fontSize: 32, lineHeight: 1.25 }}>
            {title}
          </Heading>
          {children}
          <Hr style={{ margin: "32px 0 16px", borderColor: palette.rule }} />
          <Text style={{ margin: 0, fontSize: 15, color: palette.stone }}>
            ფესვები თანხას არ ინახავს: დონორი მას პირდაპირ მიმღებს ურიცხავს.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
