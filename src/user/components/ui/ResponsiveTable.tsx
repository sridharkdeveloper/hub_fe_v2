import type { ReactNode } from 'react';

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
}

interface ResponsiveTableProps<T> {
  data: readonly T[];
  columns: readonly TableColumn<T>[];
  getRowKey: (row: T) => string;
  emptyMessage?: string;
  caption?: string;
}

/**
 * Shared ResponsiveTable:
 * - Mobile (0-639px): renders stacked cards with zero horizontal page scroll
 * - Tablet & Desktop (640px+): renders standard semantic table wrapped in contained horizontal scroll
 */
export function ResponsiveTable<T>({
  data,
  columns,
  getRowKey,
  emptyMessage = 'No records available.',
  caption,
}: ResponsiveTableProps<T>) {
  if (data.length === 0) {
    return (
      <div className="rounded-md bg-light-surface border border-light-outline-variant/70 p-6 text-center font-body text-body-md text-light-on-surface-variant">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="w-full min-w-0">
      {/* Mobile Stacked Cards */}
      <div className="sm:hidden flex flex-col gap-3">
        {data.map((row) => (
          <article
            key={getRowKey(row)}
            className="rounded-md bg-light-surface border border-light-outline-variant/70 p-4 flex flex-col gap-2.5 min-w-0"
          >
            {columns.map((col) => (
              <div key={col.key} className="flex items-start justify-between gap-3 min-w-0">
                <span className="font-body text-body-sm font-medium text-light-on-surface-variant shrink-0">
                  {col.header}
                </span>
                <div className="font-body text-body-md text-light-on-surface text-right break-words min-w-0">
                  {col.render(row)}
                </div>
              </div>
            ))}
          </article>
        ))}
      </div>

      {/* Tablet & Desktop Table (contained horizontal scroll) */}
      <div className="hidden sm:block w-full max-w-full overflow-x-auto rounded-md bg-light-surface border border-light-outline-variant/70">
        <table className="w-full border-collapse text-left">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-light-outline-variant/60 bg-light-surface-container-low">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 font-body text-label-md font-semibold text-light-on-surface whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/40">
            {data.map((row) => (
              <tr key={getRowKey(row)} className="hover:bg-light-surface-container-low/60 transition-colors">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 font-body text-body-md text-light-on-surface ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
