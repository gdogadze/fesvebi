import { cn } from "@/lib/utils";

interface StatusFilterProps<Status extends string> {
  label: string;
  options: readonly { value: Status; label: string }[];
  /** `null` while something else decides what the list shows, such as a search. */
  selected: Status | null;
  onSelect: (status: Status) => void;
}

/** The buttons above a list in a panel that choose which of its items show. */
export function StatusFilter<Status extends string>({
  label,
  options,
  selected,
  onSelect,
}: StatusFilterProps<Status>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === selected}
          onClick={() => onSelect(option.value)}
          className={cn(
            "min-h-11 rounded-full border-2 px-4.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            option.value === selected
              ? "border-foreground bg-foreground text-background"
              : "border-input hover:bg-muted",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
