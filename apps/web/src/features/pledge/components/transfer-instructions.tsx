"use client";

import { formatIban } from "@fesvebi/shared/iban";
import { formatGel, tetriToGel } from "@fesvebi/shared/money";
import {
  transferDeadline,
  type TransferInstructions as Instructions,
} from "@fesvebi/shared/pledge";
import type { PublicRound } from "@fesvebi/shared/rounds/public-round";
import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, type ReactNode, useState } from "react";
import { Note } from "@/components/note";
import { Button } from "@/components/ui/button";
import { focusOnMount } from "@/lib/focus-on-mount";
import { useFormatDay } from "@/lib/format-day";

interface TransferInstructionsProps {
  round: Pick<PublicRound, "recipient" | "fundraisingEndsAt">;
  pledge: {
    referenceCode: string;
    amountTetri: string | bigint;
    expiresAt: string;
    transferInstructions: Instructions;
  };
  /** The page of the pledge. */
  statusUrl: string;
}

/** What the donor enters in the bank. */
export function TransferInstructions({ round, pledge, statusUrl }: TransferInstructionsProps) {
  const t = useTranslations("donate.instructions");
  const [copyStatus, setCopyStatus] = useState("");
  const { accountHolder, iban, bankName, treasuryCode, purpose } = pledge.transferInstructions;
  const amount = BigInt(pledge.amountTetri);

  function copy(name: string, text: string) {
    // The same text again would not be announced.
    setCopyStatus("");
    // The browser can refuse it, and without HTTPS there is no clipboard at all.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => setCopyStatus(t("copied", { name })),
        () => setCopyStatus(t("copyFailed", { name })),
      );
  }

  return (
    <div className="flex flex-col gap-6 wrap-anywhere">
      <h1
        ref={focusOnMount}
        tabIndex={-1}
        className="text-[32px] leading-[1.15] font-bold tracking-[-0.01em] outline-none"
      >
        {t("title")}
      </h1>
      <TransferPath recipient={round.recipient?.legalName ?? accountHolder} />
      <section aria-label={t("details")} className="mt-1">
        <ul className="rounded-2xl border bg-card px-5 py-2">
          <Detail name={t("purpose")} copied={purpose} onCopy={copy} isMain>
            <Purpose text={purpose} code={pledge.referenceCode} />
          </Detail>
          <Detail name={t("amount")} copied={tetriToGel(amount)} onCopy={copy}>
            {formatGel(amount)}
          </Detail>
          <Detail name={t("accountHolder")} copied={accountHolder} onCopy={copy}>
            {accountHolder}
          </Detail>
          <Detail name={t("iban")} copied={iban} onCopy={copy}>
            {formatIban(iban)}
          </Detail>
          <Detail name={t("bankName")} copied={bankName} onCopy={copy}>
            {bankName}
          </Detail>
          {treasuryCode && (
            <Detail name={t("treasuryCode")} copied={treasuryCode} onCopy={copy}>
              {treasuryCode}
            </Detail>
          )}
        </ul>
        <p aria-live="polite" className="text-[15px] text-muted-foreground not-empty:pt-3">
          {copyStatus}
        </p>
      </section>
      <div className="flex flex-col gap-4">
        <Deadline
          fundraisingEndsAt={round.fundraisingEndsAt}
          expiresAt={new Date(pledge.expiresAt)}
        />
        <Button asChild size="lg" className="w-full">
          {/* Not `Link`: it would load the page, and send the token, before the donor asks. */}
          <a href={statusUrl}>{t("status")}</a>
        </Button>
        <p className="text-base text-muted-foreground">{t("emailed")}</p>
      </div>
    </div>
  );
}

/**
 * From the bank of the donor to the recipient: dashed, because the money is not there yet. Green is
 * only the outline of the place where it will be confirmed.
 */
function TransferPath({ recipient }: { recipient: string }) {
  const t = useTranslations("donate.instructions");
  return (
    <ol>
      <li className="relative pb-6.5 pl-15">
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-[17px] border-l-10 border-dashed border-primary"
        />
        <span
          aria-hidden="true"
          className="absolute -top-0.5 left-1 size-9 rounded-full bg-primary"
        />
        <h2 className="mb-1 text-xl leading-[1.4] font-bold">{t("bankTitle")}</h2>
        <p className="text-base text-muted-foreground">{t("bankText")}</p>
      </li>
      <li className="relative pl-15">
        <span
          aria-hidden="true"
          className="absolute -top-0.5 left-1 size-9 rounded-full border-4 border-confirmed bg-background"
        />
        <h2 className="mb-1 text-xl leading-[1.4] font-bold">{recipient}</h2>
        <p className="text-base text-muted-foreground">{t("recipientText")}</p>
      </li>
    </ol>
  );
}

/**
 * The code can stand anywhere in the purpose, also more than once. It stays on one line, and not with
 * another hyphen: whoever selects the text has to copy the real one.
 */
function Purpose({ text, code }: { text: string; code: string }) {
  return text.split(code).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <span className="whitespace-nowrap">{code}</span>}
      {part}
    </Fragment>
  ));
}

interface DetailProps {
  name: string;
  /** What goes to the clipboard: without the spaces and signs that are only for reading. */
  copied: string;
  onCopy: (name: string, text: string) => void;
  /** The purpose, without which the transfer cannot be found. */
  isMain?: boolean;
  children: ReactNode;
}

function Detail({ name, copied, onCopy, isMain = false, children }: DetailProps) {
  const t = useTranslations("donate.instructions");
  return (
    <li className="border-t first:border-t-0">
      <div className="flex items-center justify-between gap-3 py-3">
        <div className="min-w-0">
          <p className="text-[15px] text-muted-foreground">{name}</p>
          <p
            className={
              isMain
                ? // Smaller at 320 px, where the usual first word of the purpose would break.
                  "mt-0.5 text-[19px] min-[360px]:text-[22px] leading-[1.4] font-bold"
                : "mt-0.5 leading-[1.4] font-bold tabular-nums"
            }
          >
            {children}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={t("copy", { name })}
          className="bg-accent text-primary hover:bg-accent hover:text-primary-hover"
          onClick={() => onCopy(name, copied)}
        >
          <Copy aria-hidden="true" className="size-5.5" />
        </Button>
      </div>
      {isMain && <Note variant="warning">{t("codeNeeded")}</Note>}
    </li>
  );
}

interface DeadlineProps {
  fundraisingEndsAt: Date | null;
  expiresAt: Date;
}

function Deadline({ fundraisingEndsAt, expiresAt }: DeadlineProps) {
  const t = useTranslations("donate.instructions");
  const formatDay = useFormatDay();
  const deadline = transferDeadline(expiresAt, fundraisingEndsAt ?? expiresAt);
  return (
    <p>
      {t.rich(deadline < expiresAt ? "fundraisingEnds" : "codeExpires", {
        day: formatDay(deadline, { form: "by", isInSentence: true }),
        strong: (text) => <strong>{text}</strong>,
      })}
    </p>
  );
}
