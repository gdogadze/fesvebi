import { parseGelToTetri, parseSignedGelToTetri, tetriToGel } from "@fesvebi/shared/money";
import { type ComponentProps, useState } from "react";
import { TextField } from "@/components/text-field";
import { cn } from "@/lib/utils";

interface AmountFieldProps extends Omit<
  ComponentProps<typeof TextField>,
  "value" | "defaultValue" | "onChange"
> {
  /** Tetri as in JSON. */
  value: string | null | undefined;
  /** Gets tetri, `null` for an empty field, or the text itself when it is not an amount. */
  onChange: (value: string | null) => void;
  /** The amount can be negative. */
  isSigned?: boolean;
}

/** An amount that a person types in GEL. The form works with tetri. */
export function AmountField({
  value,
  onChange,
  isSigned = false,
  className,
  ...field
}: AmountFieldProps) {
  const [text, setText] = useState(() =>
    value ? tetriToGel(BigInt(value)).replace(".", ",") : "",
  );
  return (
    <TextField
      {...field}
      // The number pad of a phone may have no minus.
      inputMode={isSigned ? "text" : "decimal"}
      autoComplete="off"
      className={cn("tabular-nums", className)}
      value={text}
      onChange={({ target }) => {
        setText(target.value);
        onChange(toTetri(target.value, isSigned ? parseSignedGelToTetri : parseGelToTetri));
      }}
    />
  );
}

/** What is not an amount stays as it is, and the schema of the form refuses it. */
function toTetri(text: string, parse: (text: string) => bigint): string | null {
  if (!text.trim()) return null;
  try {
    return parse(text).toString();
  } catch {
    return text;
  }
}
