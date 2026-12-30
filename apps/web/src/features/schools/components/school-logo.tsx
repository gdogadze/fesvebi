import { School } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/** Decorative: whoever uses it also writes the name of the school next to it. */
export function SchoolLogo({ url, className }: { url: string | null; className?: string }) {
  const box = cn("size-14 shrink-0 rounded-lg", className);
  if (!url) {
    return (
      <span className={cn("flex items-center justify-center bg-muted", box)}>
        <School aria-hidden="true" className="size-6 text-muted-foreground" />
      </span>
    );
  }
  return (
    <Image
      // The storage serves it as it is: its address is not known to the image optimizer.
      unoptimized
      src={url}
      alt=""
      width={64}
      height={64}
      className={cn("object-contain", box)}
    />
  );
}
