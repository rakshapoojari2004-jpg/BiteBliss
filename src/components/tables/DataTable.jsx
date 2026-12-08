import { EmptyState, LoadingState } from '../common/UI';

export function DataTable({
  columns,
  rows,
  keyField = 'id',
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Add your first record to populate this table.',
  emptyAction = null,
}) {
  if (loading) return <LoadingState />;
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gold-border/80 bg-charcoal">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-gold-border/80 bg-raised">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-4 py-3 text-xs font-medium uppercase tracking-wider text-gold-light whitespace-nowrap ${col.headerClass || ''}`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gold-border/50">
          {rows.map((row) => (
            <tr key={row[keyField]} className="hover:bg-raised/60 transition-colors">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-3.5 text-sm text-ivory align-middle ${col.cellClass || ''}`}
                >
                  {col.render ? col.render(row) : row[col.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
