import { cn } from "@/lib/utils";

interface QuestionDetailsProps {
  details: { name: string; value: string }[];
  className?: string;
}

/**
 * What a question is about, as on `school-pledge-confirm-phone`. Only spans, because the text of a
 * dialog is a paragraph.
 */
export function QuestionDetails({ details, className }: QuestionDetailsProps) {
  return (
    <span
      className={cn(
        "mt-3 flex flex-wrap gap-x-8 gap-y-2 rounded-2xl bg-muted px-5 py-4",
        className,
      )}
    >
      {details.map(({ name, value }) => (
        <span key={name} className="flex flex-1 flex-col not-first:last:text-right">
          <span className="text-[15px] text-muted-foreground">{name}</span>
          <strong className="text-xl tabular-nums">{value}</strong>
        </span>
      ))}
    </span>
  );
}
