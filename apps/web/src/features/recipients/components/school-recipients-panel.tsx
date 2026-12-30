"use client";

import {
  getSchoolRecipientsListQueryKey,
  type RecipientDetailDtoOutput,
  useSchoolRecipientsList,
} from "@fesvebi/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ItemDetail } from "@/components/item-detail";
import { LoadFailure } from "@/components/load-failure";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { RecipientDetails } from "@/features/recipients/components/recipient-details";
import { RecipientForm } from "@/features/recipients/components/recipient-form";
import { useApiErrorText } from "@/lib/api-error";
import { focusOnMount } from "@/lib/focus-on-mount";

/** The form that is open. Without a recipient it adds a new one. */
interface OpenForm {
  recipient?: RecipientDetailDtoOutput;
}

/** How the form was closed. The focus goes to the outcome, or back to the button that opened it. */
interface ClosedForm extends OpenForm {
  outcome?: string;
}

/** The bank details of the active school, or the form for one of them. */
export function SchoolRecipientsPanel() {
  const t = useTranslations("recipients");
  const apiErrorText = useApiErrorText();
  const queryClient = useQueryClient();
  const { data, error, refetch } = useSchoolRecipientsList();
  const [form, setForm] = useState<OpenForm | null>(null);
  const [closed, setClosed] = useState<ClosedForm | null>(null);

  function close(closedForm: ClosedForm) {
    setClosed(closedForm);
    setForm(null);
  }

  function showSaved(saved: RecipientDetailDtoOutput) {
    queryClient.setQueryData<RecipientDetailDtoOutput[]>(
      getSchoolRecipientsListQueryKey(),
      (current = []) =>
        current.some(({ id }) => id === saved.id)
          ? current.map((other) => (other.id === saved.id ? saved : other))
          : [...current, saved],
    );
    close({ outcome: t(saved.verifiedAt ? "unchanged" : "saved") });
  }

  /** For the button that opened the closed form. */
  const returnFocus = (id?: string) =>
    closed && !closed.outcome && closed.recipient?.id === id ? focusOnMount : undefined;

  if (!data) {
    if (!error) return <p role="status">{t("loading")}</p>;
    return (
      <LoadFailure message={apiErrorText(error, t("loadFailed"))} retry={() => void refetch()} />
    );
  }
  if (form) {
    return (
      <RecipientForm
        recipient={form.recipient}
        onSaved={showSaved}
        onCancel={() => close({ recipient: form.recipient })}
      />
    );
  }
  return (
    <div className="flex max-w-160 flex-col gap-7">
      {closed?.outcome && (
        <div ref={focusOnMount} tabIndex={-1} className="outline-none">
          <Note>{closed.outcome}</Note>
        </div>
      )}
      <p>{t("intro")}</p>
      {data.length === 0 && <p className="text-muted-foreground">{t("empty")}</p>}
      {data.map((recipient) => (
        <ItemDetail key={recipient.id} title={recipient.legalName}>
          <RecipientDetails recipient={recipient} />
          <div>
            <Button
              ref={returnFocus(recipient.id)}
              variant="outline"
              size="sm"
              aria-label={t("editOf", { name: recipient.legalName })}
              onClick={() => setForm({ recipient })}
            >
              {t("edit")}
            </Button>
          </div>
        </ItemDetail>
      ))}
      <div>
        <Button ref={returnFocus()} onClick={() => setForm({})}>
          {t("add")}
        </Button>
      </div>
    </div>
  );
}
