import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PeopleTableProps {
  label: string;
  /** The last column holds the action of a row, so its title is only read out. */
  columns: string[];
  /** The index of a column with money, which is aligned to the right. */
  amountColumn?: number;
  rows: { id: string; cells: ReactNode[] }[];
}

/**
 * The table of `school-pledges`. On a phone it is a list, and every value has the title of its
 * column in front. Browsers forget that a table is one when its `display` changes, hence the roles.
 */
export function PeopleTable({ label, columns, amountColumn, rows }: PeopleTableProps) {
  const last = columns.length - 1;
  return (
    <table role="table" aria-label={label} className="w-full max-lg:block">
      <thead role="rowgroup" className="max-lg:sr-only">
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
      <tbody role="rowgroup" className="max-lg:block max-lg:border-t-2 max-lg:border-foreground">
        {rows.map(({ id, cells }) => (
          <tr
            key={id}
            role="row"
            className="max-lg:flex max-lg:flex-col max-lg:items-start max-lg:border-b max-lg:py-3"
          >
            {cells.map((cell, index) => {
              const column = columns[index];
              if (index === 0) {
                return (
                  <th
                    key={column}
                    role="rowheader"
                    scope="row"
                    className="text-left font-bold wrap-anywhere lg:border-b lg:px-3.5 lg:py-3"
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
                    "lg:border-b lg:px-3.5 lg:py-3 lg:whitespace-nowrap lg:last:text-right",
                    index === amountColumn && "tabular-nums lg:text-right",
                  )}
                >
                  {index < last && (
                    <span aria-hidden="true" className="text-muted-foreground lg:hidden">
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
