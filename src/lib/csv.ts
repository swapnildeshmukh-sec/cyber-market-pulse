export type CsvCell = string | number | boolean | null | undefined;

/** Builds a CSV document. Text cells are quoted when needed; cells that start with = + - @ are prefixed
 *  with an apostrophe so spreadsheet programs treat them as text. */
export function toCsv(head: string[], rows: CsvCell[][]): string {
  const cell = (value: CsvCell): string => {
    const text = value === null || value === undefined ? '' : String(value);
    const guarded = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
  };
  return [head.join(','), ...rows.map((row) => row.map(cell).join(','))].join('\n');
}

/** Offers a CSV file for download. */
export function downloadCsv(filename: string, head: string[], rows: CsvCell[][]): void {
  const url = URL.createObjectURL(new Blob([toCsv(head, rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
