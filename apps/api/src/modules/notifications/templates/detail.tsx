import type { ReactNode } from "react";
import { Paragraph } from "./paragraph";

/** One line of data with its name. */
export function Detail({ name, value }: { name: string; value: ReactNode }) {
  return (
    <Paragraph style={{ margin: "0 0 8px" }}>
      {name}: <strong>{value}</strong>
    </Paragraph>
  );
}
