import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

/** The same classes for both widths. Tailwind needs their full names. */
const LAYOUTS = {
  lg: {
    table: "max-lg:block",
    head: "max-lg:sr-only",
    body: "max-lg:block max-lg:border-t-2 max-lg:border-foreground",
    row: "max-lg:flex max-lg:flex-col max-lg:items-start max-lg:border-b max-lg:py-3",
    cell: "lg:border-b lg:px-3.5 lg:py-3",
    value: "max-lg:wrap-anywhere lg:whitespace-nowrap lg:last:text-right",
    amount: "lg:text-right",
    title: "lg:hidden",
  },
  xl: {
    table: "max-xl:block",
    head: "max-xl:sr-only",
    body: "max-xl:block max-xl:border-t-2 max-xl:border-foreground",
    row: "max-xl:flex max-xl:flex-col max-xl:items-start max-xl:border-b max-xl:py-3",
    cell: "xl:border-b xl:px-3.5 xl:py-3",
    value: "max-xl:wrap-anywhere xl:whitespace-nowrap xl:last:text-right",
    amount: "xl:text-right",
    title: "xl:hidden",
  },
};

interface PeopleTableProps {
  label: string;
  /** The last column holds the action of a row, so its title is only read out. */
  columns: string[];
  /** The index of a column with money, which is aligned to the right. */
  amountColumn?: number;
  /** The width of the window from which the columns fit next to the sidebar. */
  tableFrom?: keyof typeof LAYOUTS;
  /** For a table that grows: the focus moves to its new rows. */
  bodyRef?: Ref<HTMLTableSectionElement>;
  rows: { id: string; cells: ReactNode[] }[];
}

/**
 * The table of `school-pledges`. In a narrow window it is a list, and every value has the title of its
 * column in front. Browsers forget that a table is one when its `display` changes, hence the roles.
 */
export function PeopleTable({
  label,
  columns,
  amountColumn,
  tableFrom = "lg",
  bodyRef,
  rows,
}: PeopleTableProps) {
  const layout = LAYOUTS[tableFrom];
  const last = columns.length - 1;
  return (
    <table role="table" aria-label={label} className={cn("w-full", layout.table)}>
      <thead role="rowgroup" className={layout.head}>
        <tr role="row">
          {columns.map((column, index) => (
            <th
              key={column}
              role="columnheader"
              scope="col"
              className={cn(
                "border-b-2 border-foreground px-3.5 py-3 text-left text-[15px] font-semibold text-muted-foreground last:text-right",
                index === amountColumn && "text-right",
              )}
            >
              {index === last ? <span className="sr-only">{column}</span> : column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody ref={bodyRef} role="rowgroup" className={layout.body}>
        {rows.map(({ id, cells }) => (
          <tr
            key={id}
            role="row"
            tabIndex={bodyRef ? -1 : undefined}
            className={cn("outline-none", layout.row)}
          >
            {cells.map((cell, index) => {
              const column = columns[index];
              if (index === 0) {
                return (
                  <th
                    key={column}
                    role="rowheader"
                    scope="row"
                    className={cn("text-left font-bold wrap-anywhere", layout.cell)}
                  >
                    {cell}
                  </th>
                );
              }
              return (
                <td
                  key={column}
                  role="cell"
                  className={cn(
                    layout.cell,
                    layout.value,
                    index === amountColumn && ["tabular-nums", layout.amount],
                  )}
                >
                  {index < last && (
                    <span aria-hidden="true" className={cn("text-muted-foreground", layout.title)}>
                      {`${column}: `}
                    </span>
                  )}
                  {cell}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
