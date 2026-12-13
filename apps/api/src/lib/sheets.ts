import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';

export const normKey = (k: string) => String(k ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Parses an uploaded .xlsx or .csv into rows keyed by normalised header names. */
export async function readSheet(buf: Buffer, filename: string): Promise<Record<string, string>[]> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv')) {
    const recs: Record<string, string>[] = parseCsv(buf, { columns: (h: string[]) => h.map(normKey), skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
    return recs;
  }
  if (lower.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as any);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const headers: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => (headers[i] = normKey(String(c.text ?? ''))));
    const rows: Record<string, string>[] = [];
    ws.eachRow({ includeEmpty: false }, (row, rn) => {
      if (rn === 1) return;
      const o: Record<string, string> = {};
      row.eachCell({ includeEmpty: true }, (c, i) => {
        if (headers[i]) o[headers[i]] = String(c.text ?? '').trim();
      });
      if (Object.values(o).some((v) => v !== '')) rows.push(o);
    });
    return rows;
  }
  throw new Error('Upload a .xlsx or .csv file');
}

export async function templateWorkbook(sheetName: string, headers: string[], examples: (string | number)[][], notes: string[] = []) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'AITR Smart Assessment Portal';
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF373486' } };
  examples.forEach((e) => ws.addRow(e));
  ws.columns.forEach((c) => (c.width = 22));
  if (notes.length) {
    const n = wb.addWorksheet('Instructions');
    notes.forEach((t) => n.addRow([t]));
    n.getColumn(1).width = 120;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
