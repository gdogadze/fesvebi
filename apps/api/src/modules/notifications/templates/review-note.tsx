import { Fragment } from "react";
import { Paragraph } from "./paragraph";

/** What the operator wrote about something that was not approved. */
export function ReviewNote({ text }: { text: string }) {
  return (
    <>
      <Paragraph style={{ margin: "0 0 4px" }}>ოპერატორის შენიშვნა:</Paragraph>
      <Paragraph>
        {/* Not `pre-wrap`: an email client makes the plain text from the HTML and ignores styles. */}
        {text.split(/\r?\n/).map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {line}
          </Fragment>
        ))}
      </Paragraph>
    </>
  );
}
