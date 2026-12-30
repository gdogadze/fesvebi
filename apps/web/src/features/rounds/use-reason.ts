import { roundTransitionSchema } from "@fesvebi/shared/rounds/transitions";
import { type ChangeEvent, useRef, useState } from "react";

const MAX_LENGTH = roundTransitionSchema.shape.reason.unwrap().maxLength ?? undefined;

/** The field for a text without which the round does not change its status. */
export function useReason() {
  const [reason, setReason] = useState("");
  const [isMissing, setIsMissing] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  /** Whether the text is there. Otherwise the user is sent to the field. */
  function checkReason(): boolean {
    const isGiven = reason.trim() !== "";
    setIsMissing(!isGiven);
    if (!isGiven) fieldRef.current?.focus();
    return isGiven;
  }

  const forgetMissing = () => setIsMissing(false);

  const field = {
    maxLength: MAX_LENGTH,
    value: reason,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
      setReason(event.target.value);
      setIsMissing(false);
    },
  };
  return { reason, isMissing, checkReason, forgetMissing, fieldRef, field };
}
