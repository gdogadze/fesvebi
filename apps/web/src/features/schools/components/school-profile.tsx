import type { PublicSchool } from "@fesvebi/shared/public-school";
import { useTranslations } from "next-intl";
import { Note } from "@/components/note";
import { SchoolLogo } from "./school-logo";

/** The top of the page of a school. */
export function SchoolProfile({ school }: { school: PublicSchool }) {
  const t = useTranslations("schools");
  const { name, municipality, address, description, logoUrl, suspended } = school;
  return (
    <div className="flex flex-col gap-4 text-[17px] wrap-anywhere">
      {suspended && <Note variant="warning">{t("suspended")}</Note>}
      <div className="flex items-center gap-4">
        <SchoolLogo url={logoUrl} className="size-18 rounded-[12px]" />
        <div className="min-w-0">
          <h1 className="text-[27px] leading-[1.15] font-bold tracking-[-0.01em]">{name}</h1>
          <p className="text-base text-muted-foreground">{municipality.nameKa}</p>
        </div>
      </div>
      {description && <p className="whitespace-pre-line">{description}</p>}
      {address && <p className="text-base text-muted-foreground">{address}</p>}
    </div>
  );
}
