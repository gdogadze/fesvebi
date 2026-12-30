import { useTranslations } from "next-intl";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";

/** Stands in for data of a panel that could not be loaded, and offers to try again. */
export function LoadFailure({ message, retry }: { message: string; retry: () => void }) {
  const t = useTranslations("panel");
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <Note variant="warning">{message}</Note>
      <Button variant="outline" size="sm" onClick={retry}>
        {t("retry")}
      </Button>
    </div>
  );
}
