import type { CSSProperties, PropsWithChildren } from "react";
import { Text } from "react-email";

/** Text in the size of the layout, with space for what follows it. */
export function Paragraph({ style, children }: PropsWithChildren<{ style?: CSSProperties }>) {
  return (
    <Text style={{ margin: "0 0 24px", fontSize: "inherit", lineHeight: "inherit", ...style }}>
      {children}
    </Text>
  );
}
