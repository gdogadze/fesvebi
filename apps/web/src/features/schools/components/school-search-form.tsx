import { MAX_SCHOOL_SEARCH_LENGTH } from "@fesvebi/shared/school-search";
import type { municipalitySchema } from "@fesvebi/shared/municipality";
import { useTranslations } from "next-intl";
import type { z } from "zod";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { SchoolSearch } from "../school-search";

interface SchoolSearchFormProps {
  search: SchoolSearch;
  municipalities: z.infer<typeof municipalitySchema>[];
}

/** A plain form: it works without JavaScript, and the new page is announced like any other. */
export function SchoolSearchForm({ search, municipalities }: SchoolSearchFormProps) {
  const t = useTranslations();
  return (
    <form action="/schools" role="search" className="mt-1 flex flex-col gap-4">
      <TextField
        id="q"
        name="q"
        type="search"
        label={t("schools.name")}
        hint={t("schools.nameHint")}
        defaultValue={search.q}
        maxLength={MAX_SCHOOL_SEARCH_LENGTH}
      />
      <Field>
        <FieldLabel htmlFor="municipality">{t("municipality.label")}</FieldLabel>
        <NativeSelect
          id="municipality"
          name="municipalityId"
          defaultValue={search.municipalityId ?? ""}
        >
          <NativeSelectOption value="">{t("schools.allMunicipalities")}</NativeSelectOption>
          {municipalities.map(({ id, nameKa }) => (
            <NativeSelectOption key={id} value={id}>
              {nameKa}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Button type="submit" size="lg">
        {t("schools.search")}
      </Button>
    </form>
  );
}
