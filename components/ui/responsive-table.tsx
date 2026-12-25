import type { ReactNode } from "react";

export type ResponsiveTableColumn = {
  key: string;
  header: ReactNode;
  className?: string;
  mobileLabel?: ReactNode;
  hideOnMobile?: boolean;
};

export type ResponsiveTableRow = {
  key: string;
  cells: Record<string, ReactNode>;
  mobileTitle?: ReactNode;
  actions?: ReactNode;
};

export type ResponsiveTableProps = {
  columns: ResponsiveTableColumn[];
  rows: ResponsiveTableRow[];
  minWidth?: string;
  empty?: ReactNode;
  ariaLabel?: string;
};

export function ResponsiveTable({
  columns,
  rows,
  minWidth = "min-w-[640px]",
  empty,
  ariaLabel,
}: ResponsiveTableProps) {
  if (rows.length === 0) {
    return <>{empty ?? null}</>;
  }

  const mobileColumns = columns.filter((column) => !column.hideOnMobile);

  return (
    <>
      <div
        className="hidden overflow-hidden rounded-2xl border border-border bg-surface md:block"
        data-testid="responsive-table-desktop"
      >
        <div className="overflow-x-auto">
          <table
            aria-label={ariaLabel}
            className={["w-full text-left text-sm", minWidth].join(" ")}
          >
            <thead className="bg-surface-2 text-muted">
              <tr>
                {columns.map((column) => (
                  <th
                    className={["px-4 py-3 font-medium", column.className]
                      .filter(Boolean)
                      .join(" ")}
                    key={column.key}
                    scope="col"
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr
                  className="transition-colors hover:bg-surface-2/60"
                  key={row.key}
                >
                  {columns.map((column) => (
                    <td
                      className={["px-4 py-3 align-top", column.className]
                        .filter(Boolean)
                        .join(" ")}
                      key={column.key}
                    >
                      {row.cells[column.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ul
        aria-label={ariaLabel}
        className="space-y-3 md:hidden"
        data-testid="responsive-table-mobile"
      >
        {rows.map((row) => (
          <li
            className="rounded-2xl border border-border bg-surface p-4"
            key={row.key}
          >
            {row.mobileTitle ? (
              <div className="font-semibold text-foreground">
                {row.mobileTitle}
              </div>
            ) : null}
            <dl className="mt-2 space-y-1 text-sm">
              {mobileColumns.map((column) => (
                <div
                  className="flex flex-wrap items-start justify-between gap-2"
                  key={column.key}
                >
                  <dt className="text-xs text-muted">
                    {column.mobileLabel ?? column.header}
                  </dt>
                  <dd className="min-w-0 break-words text-right text-foreground">
                    {row.cells[column.key]}
                  </dd>
                </div>
              ))}
            </dl>
            {row.actions ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:px-1">
                {row.actions}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
