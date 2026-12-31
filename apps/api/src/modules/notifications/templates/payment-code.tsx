/** Stays on one line. Not with another hyphen: the donor copies the code into the bank. */
export function PaymentCode({ code }: { code: string }) {
  return <span style={{ whiteSpace: "nowrap" }}>{code}</span>;
}
