import { cn } from "@/lib/utils";

/** The root mark. Decorative: whoever uses it also writes the site name next to it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 96 96"
      fill="none"
      className={cn("shrink-0 rounded-[23%] stroke-primary-foreground", className)}
    >
      <rect width="96" height="96" className="fill-primary stroke-none" />
      <path strokeWidth="10" d="M48 -2V98" />
      <path strokeWidth="8" d="M48 14C48 34 34 32 22 36C8 40.5 -2 50 -8 70" />
      <path strokeWidth="8" d="M48 27C48 47 62 45 74 49C88 53.5 98 63 104 83" />
      <path strokeWidth="7" d="M48 48C48 68 24 62 20 100" />
      <path strokeWidth="7" d="M48 62C48 80 68 76 72 100" />
    </svg>
  );
}
