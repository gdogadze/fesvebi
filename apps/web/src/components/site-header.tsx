import { SiteLink } from "@/components/site-link";
import { SkipLink } from "@/components/skip-link";

export function SiteHeader() {
  return (
    <header className="border-b">
      <SkipLink />
      <div className="mx-auto flex h-16 max-w-5xl items-center px-4">
        <SiteLink />
      </div>
    </header>
  );
}
