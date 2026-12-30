"use client";

import { schoolMembersInvite } from "@fesvebi/api-client";
import { schoolRoleSchema } from "@fesvebi/shared/auth";
import {
  INVITATION_ALREADY_PENDING,
  SCHOOL_MEMBER_EXISTS,
  schoolInvitationSchema,
} from "@fesvebi/shared/school-members";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Note } from "@/components/note";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { apiErrorCode, useApiErrorText } from "@/lib/api-error";

type SchoolInvitation = z.infer<typeof schoolInvitationSchema>;

/** Refusals that are about the address, so its field shows them. */
const EMAIL_REFUSALS = [SCHOOL_MEMBER_EXISTS, INVITATION_ALREADY_PENDING] as const;
const emailRefusal = (code?: string) => EMAIL_REFUSALS.find((refusal) => refusal === code);

/** Most schools have one admin and invite an accountant. */
const EMPTY: SchoolInvitation = { email: "", role: "SCHOOL_ACCOUNTANT" };

/** Invites someone to the active school. */
export function SchoolInvitationForm({ onSent }: { onSent: () => void }) {
  const t = useTranslations();
  const apiErrorText = useApiErrorText();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { register, handleSubmit, setError, reset, formState } = useForm({
    resolver: zodResolver(schoolInvitationSchema),
    defaultValues: EMPTY,
  });
  const { errors, isSubmitting } = formState;

  function emailError() {
    if (!errors.email) return undefined;
    const refusal = emailRefusal(errors.email.type);
    return t(refusal ? `errors.${refusal}` : "schoolMembers.emailInvalid");
  }

  async function send(invitation: SchoolInvitation) {
    setSentTo(null);
    setFailure(null);
    try {
      const { email } = await schoolMembersInvite(invitation);
      reset();
      setSentTo(email);
      onSent();
    } catch (error) {
      const refusal = emailRefusal(apiErrorCode(error));
      if (refusal) return setError("email", { type: refusal }, { shouldFocus: true });
      setFailure(apiErrorText(error, t("schoolMembers.sendFailed")));
    }
  }

  return (
    <form
      noValidate
      className="flex max-w-160 flex-col gap-4.5"
      onSubmit={(event) => void handleSubmit(send)(event)}
    >
      <TextField
        id="email"
        type="email"
        // The address of someone else.
        autoComplete="off"
        label={t("schoolMembers.email")}
        hint={t("schoolMembers.emailHint")}
        error={emailError()}
        {...register("email")}
      />
      <Field>
        <FieldLabel htmlFor="role">{t("schoolMembers.role")}</FieldLabel>
        <NativeSelect id="role" aria-describedby="role-hint" {...register("role")}>
          {schoolRoleSchema.options.toReversed().map((role) => (
            <NativeSelectOption key={role} value={role}>
              {t(`schoolRoles.${role}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription id="role-hint">{t("schoolMembers.roleHint")}</FieldDescription>
      </Field>
      <div>
        <Button type="submit" disabled={isSubmitting}>
          {t(isSubmitting ? "schoolMembers.sending" : "schoolMembers.send")}
        </Button>
        <div aria-live="polite">
          {failure && (
            <div className="pt-5">
              <Note variant="warning">{failure}</Note>
            </div>
          )}
          {sentTo && (
            <div className="pt-5">
              <Note>{t("schoolMembers.sent", { email: sentTo })}</Note>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
