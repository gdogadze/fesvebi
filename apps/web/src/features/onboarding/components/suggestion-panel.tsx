"use client";

import {
  getOperatorSuggestionsListQueryKey,
  operatorSuggestionsList,
  type SuggestionPageDtoOutputItemsItem,
} from "@fesvebi/api-client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { DetailRow, ItemDetail } from "@/components/item-detail";
import { ItemList } from "@/components/item-list";
import { useFormatDay } from "@/lib/format-day";

/** The schools that visitors suggested, and next to the list everything about the chosen one. */
export function SuggestionPanel() {
  const t = useTranslations("suggestions");
  const formatDay = useFormatDay();
  const [selected, setSelected] = useState<SuggestionPageDtoOutputItemsItem | null>(null);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ItemList
        queryKey={getOperatorSuggestionsListQueryKey()}
        loadPage={(cursor, signal) => operatorSuggestionsList({ cursor }, { signal })}
        texts={{
          label: t("title"),
          loading: t("loading"),
          failed: t("loadFailed"),
          empty: t("empty"),
        }}
        describe={({ schoolName, municipality, createdAt }) => {
          const day = formatDay(createdAt);
          return {
            title: schoolName,
            details: municipality ? t("sentFrom", { municipality: municipality.nameKa, day }) : day,
          };
        }}
        selectedId={selected?.id ?? null}
        onSelect={(suggestion) => setSelected(suggestion)}
      />
      {selected ? (
        <Suggestion key={selected.id} suggestion={selected} />
      ) : (
        <p className="text-muted-foreground max-lg:hidden">{t("choose")}</p>
      )}
    </div>
  );
}

function Suggestion({ suggestion }: { suggestion: SuggestionPageDtoOutputItemsItem }) {
  const { schoolName, municipality, message, suggesterEmail, createdAt } = suggestion;
  const t = useTranslations("suggestions");
  const formatDay = useFormatDay();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The operator has just chosen this suggestion. On a phone it is below the list.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <ItemDetail title={schoolName} titleRef={titleRef}>
      <dl>
        <DetailRow name={t("sentOn")}>{formatDay(createdAt)}</DetailRow>
        {municipality && <DetailRow name={t("municipality")}>{municipality.nameKa}</DetailRow>}
        {message && (
          <DetailRow name={t("message")}>
            <span className="whitespace-pre-wrap">{message}</span>
          </DetailRow>
        )}
        {suggesterEmail && <DetailRow name={t("email")}>{suggesterEmail}</DetailRow>}
      </dl>
    </ItemDetail>
  );
}
