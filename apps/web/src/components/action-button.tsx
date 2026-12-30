import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { blockable } from "@/lib/blockable";

interface ActionButtonProps extends Omit<ComponentProps<typeof Button>, "asChild" | "disabled"> {
  /** While its action runs, or another one that it has to wait for. */
  isBlocked: boolean;
}

/** A button that waits for an answer. It keeps the focus and cannot be pressed twice. */
export function ActionButton({
  isBlocked,
  type = "button",
  onClick,
  ...button
}: ActionButtonProps) {
  return <Button type={type} {...button} {...blockable(isBlocked, onClick)} />;
}
