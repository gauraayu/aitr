import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ReportDoc, Table } from './reportData.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const brandDir = [path.resolve(here, '../../assets/brand'), path.resolve(process.cwd(), 'assets/brand')].find((p) => fs.existsSync(p))!;
const AITR_LOGO = path.join(brandDir, 'aitr-logo.png');
const GOG_LOGO = path.join(brandDir, 'gog-logo.png');

const C = { indigo: '#373486', deep: '#25225F', navy: '#191D40', soft: '#F0F0FA', green: '#479C55', light: '#8BCB59', text: '#202438', muted: '#697386', border: '#E3E7EF' };

function cell(v: unknown) {
  if (v === null || v === undefined) return '';
  return String(v);
}

/* ---------------- PDF ---------------- */
export function renderPdf(doc: ReportDoc, generatedBy: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true, info: { Title: doc.title, Author: 'AITR × Geeks of Gurukul — Smart Assessment & Live Proctoring Portal' } });
    const chunks: Buffer[] = [];
    pdf.on('data', (c) => chunks.push(c));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);

    const header = () => {
      const w = pdf.page.width;
      const m = pdf.page.margins.left;
      // AITR primary (larger), GoG secondary (smaller) — original images, aspect ratio preserved
      pdf.image(AITR_LOGO, m, 18, { height: 40 });
      pdf.image(GOG_LOGO, w - m - 62, 28, { height: 24 });
      pdf.fontSize(8).fillColor(C.muted).text('Smart Assessment & Live Proctoring Portal', m, 62, { width: w - 2 * m, align: 'center' });
      pdf.moveTo(m, 76).lineTo(w - m, 76).lineWidth(1.5).strokeColor(C.indigo).stroke();
      pdf.y = 86;
      pdf.x = m;
    };
    pdf.on('pageAdded', header);
    header();

    const W = () => pdf.page.width - pdf.page.margins.left - pdf.page.margins.right;
    const L = () => pdf.page.margins.left;
    const ensure = (h: number) => {
      if (pdf.y + h > pdf.page.height - pdf.page.margins.bottom - 20) pdf.addPage();
    };

    pdf.fontSize(18).fillColor(C.navy).font('Helvetica-Bold').text(doc.title, L(), pdf.y);
    if (doc.subtitle) pdf.fontSize(10).font('Helvetica').fillColor(C.muted).text(doc.subtitle);
    if (doc.demo) pdf.fontSize(8).fillColor('#D97706').text('Contains fictional demonstration data.');
    pdf.moveDown(0.6);

    // meta block
    const metaTop = pdf.y;
    pdf.rect(L(), metaTop, W(), 14 * Math.ceil(doc.meta.length / 2) + 12).fill(C.soft);
    doc.meta.forEach((m, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = L() + 10 + col * (W() / 2);
      const y = metaTop + 7 + row * 14;
      pdf.fontSize(8.5).font('Helvetica-Bold').fillColor(C.deep).text(`${m.label}: `, x, y, { continued: true }).font('Helvetica').fillColor(C.text).text(m.value, { width: W() / 2 - 20, lineBreak: false });
    });
    pdf.y = metaTop + 14 * Math.ceil(doc.meta.length / 2) + 22;

    // summary metrics grid
    if (doc.summary.length) {
      pdf.x = L();
      pdf.fontSize(11).font('Helvetica-Bold').fillColor(C.indigo).text('Summary', L());
      pdf.moveDown(0.3);
      const cols = 3, cw = W() / cols, rh = 30;
      doc.summary.forEach((s, i) => {
        if (i % cols === 0) ensure(rh + 4);
        const x = L() + (i % cols) * cw, y = pdf.y;
        pdf.rect(x + 2, y, cw - 4, rh - 4).lineWidth(0.6).strokeColor(C.border).stroke();
        pdf.fontSize(7.5).font('Helvetica').fillColor(C.muted).text(s.label, x + 8, y + 4, { width: cw - 16, lineBreak: false });
        pdf.fontSize(11).font('Helvetica-Bold').fillColor(C.navy).text(cell(s.value), x + 8, y + 13, { width: cw - 16, lineBreak: false });
        if (i % cols === cols - 1 || i === doc.summary.length - 1) pdf.y = y + rh;
        else pdf.y = y;
      });
      pdf.moveDown(0.6);
    }

    // charts (simple horizontal bars)
    for (const ch of doc.charts) {
      if (!ch.data.length) continue;
      const max = Math.max(1, ...ch.data.map((d) => d.value));
      ensure(24 + ch.data.length * 14);
      pdf.x = L();
      pdf.fontSize(10).font('Helvetica-Bold').fillColor(C.indigo).text(ch.title, L());
      pdf.moveDown(0.3);
      const labelW = 110, barW = W() - labelW - 50;
      ch.data.slice(0, 25).forEach((d, i) => {
        const y = pdf.y;
        pdf.fontSize(7.5).font('Helvetica').fillColor(C.text).text(d.label, L(), y + 1, { width: labelW - 6, lineBreak: false, ellipsis: true });
        pdf.rect(L() + labelW, y, Math.max(1, (d.value / max) * barW), 9).fill(i % 2 ? C.indigo : C.deep);
        pdf.fillColor(C.text).text(`${d.value}${ch.unit ?? ''}`, L() + labelW + (d.value / max) * barW + 4, y + 1, { lineBreak: false });
        pdf.y = y + 13;
      });
      pdf.moveDown(0.6);
    }

    for (const t of doc.tables) drawTable(pdf, t, ensure, L, W);

    // footer with page numbers + generation date
    const range = pdf.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      pdf.switchToPage(i);
      const bottom = pdf.page.height - 24;
      pdf.fontSize(7).fillColor(C.muted).font('Helvetica');
      pdf.text(`Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} by ${generatedBy} · AITR × Geeks of Gurukul`, pdf.page.margins.left, bottom, { lineBreak: false });
      pdf.text(`Page ${i + 1} of ${range.count}`, pdf.page.width - pdf.page.margins.right - 60, bottom, { width: 60, align: 'right', lineBreak: false });
    }
    pdf.end();
  });
}

function drawTable(pdf: PDFKit.PDFDocument, t: Table, ensure: (h: number) => void, L: () => number, W: () => number) {
  const rows = t.rows.slice(0, 1500);
  pdf.x = L();
  // wide tables get a landscape page so every column stays readable
  if (t.columns.length > 9 && (pdf.page as any).layout !== 'landscape' && rows.length) pdf.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
  else if (t.columns.length <= 9 && (pdf.page as any).layout === 'landscape' && pdf.y > pdf.page.height * 0.6) pdf.addPage({ size: 'A4', layout: 'portrait', margin: 36 });
  ensure(50);
  pdf.fontSize(11).font('Helvetica-Bold').fillColor(C.indigo).text(t.title ?? t.name, L());
  pdf.moveDown(0.2);
  if (!rows.length) {
    pdf.fontSize(8.5).font('Helvetica-Oblique').fillColor(C.muted).text('No records for this period.');
    pdf.moveDown(0.8);
    return;
  }
  const weights = t.columns.map((c) => c.width ?? 50);
  const total = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / total) * W());
  const fs = t.columns.length > 12 ? 6.2 : t.columns.length > 8 ? 7 : 8;
  const drawHead = () => {
    const y = pdf.y;
    pdf.rect(L(), y, W(), 16).fill(C.indigo);
    let x = L();
    t.columns.forEach((c, i) => {
      pdf.fontSize(fs).font('Helvetica-Bold').fillColor('#FFFFFF').text(c.label, x + 2, y + 4, { width: widths[i] - 4, align: c.align ?? 'left', lineBreak: false, ellipsis: true });
      x += widths[i];
    });
    pdf.y = y + 16;
  };
  drawHead();
  rows.forEach((r, ri) => {
    const texts = t.columns.map((c) => cell(r[c.key]));
    const h = Math.max(13, ...texts.map((s, i) => pdf.fontSize(fs).font('Helvetica').heightOfString(s, { width: widths[i] - 4 }) + 5));
    if (pdf.y + h > pdf.page.height - pdf.page.margins.bottom - 20) {
      pdf.addPage({ size: 'A4', layout: (pdf.page as any).layout, margin: 36 });
      drawHead();
    }
    const y = pdf.y;
    if (ri % 2) pdf.rect(L(), y, W(), h).fill('#F7F8FC');
    let x = L();
    texts.forEach((s, i) => {
      pdf.fontSize(fs).font('Helvetica').fillColor(C.text).text(s, x + 2, y + 3, { width: widths[i] - 4, align: t.columns[i].align ?? 'left' });
      x += widths[i];
    });
    pdf.y = y + h;
  });
  if (t.rows.length > rows.length) pdf.fontSize(7).fillColor(C.muted).text(`… ${t.rows.length - rows.length} more rows in the Excel export`);
  pdf.x = L();
  pdf.moveDown(0.8);
}

/* ---------------- Excel ---------------- */
export async function renderXlsx(doc: ReportDoc, generatedBy: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'AITR × Geeks of Gurukul — Smart Assessment Portal';
  wb.created = new Date();
  const sum = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] });
  const aitr = wb.addImage({ buffer: fs.readFileSync(AITR_LOGO) as any, extension: 'png' });
  const gog = wb.addImage({ buffer: fs.readFileSync(GOG_LOGO) as any, extension: 'png' });
  sum.addImage(aitr, { tl: { col: 0, row: 0 }, ext: { width: 170, height: 77 } });
  sum.addImage(gog, { tl: { col: 3, row: 0.6 }, ext: { width: 150, height: 62 } });
  sum.getColumn(1).width = 38;
  sum.getColumn(2).width = 40;
  sum.getColumn(3).width = 10;
  sum.getColumn(4).width = 26;
  for (let i = 0; i < 5; i++) sum.addRow([]);
  const title = sum.addRow([doc.title]);
  title.font = { bold: true, size: 16, color: { argb: 'FF191D40' } };
  if (doc.subtitle) sum.addRow([doc.subtitle]).font = { color: { argb: 'FF697386' } };
  sum.addRow([]);
  doc.meta.forEach((m) => { const r = sum.addRow([m.label, m.value]); r.getCell(1).font = { bold: true, color: { argb: 'FF25225F' } }; });
  sum.addRow([]);
  const h = sum.addRow(['Metric', 'Value']);
  h.eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF373486' } }; });
  doc.summary.forEach((s) => sum.addRow([s.label, s.value]));
  sum.addRow([]);
  sum.addRow([`Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} by ${generatedBy}`]).font = { italic: true, color: { argb: 'FF697386' } };

  const used = new Set(['Summary']);
  for (const t of doc.tables) {
    let name = t.name.replace(/[\\/?*[\]:]/g, '').slice(0, 31);
    while (used.has(name)) name = `${name.slice(0, 28)}_${used.size}`;
    used.add(name);
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = t.columns.map((c) => ({ header: c.label, key: c.key, width: Math.max(10, Math.min(60, (c.width ?? 60) / 4 + 6)) }));
    const hr = ws.getRow(1);
    hr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF373486' } };
    t.rows.forEach((r) => ws.addRow(Object.fromEntries(t.columns.map((c) => [c.key, r[c.key] ?? '']))));
    if (t.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ---------------- CSV (first table by default) ---------------- */
export function renderCsv(doc: ReportDoc, tableName?: string): string {
  const t = doc.tables.find((x) => x.name === tableName) ?? doc.tables[0];
  const esc = (v: unknown) => {
    let s = cell(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // CSV formula-injection guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [t.columns.map((c) => esc(c.label)).join(','), ...t.rows.map((r) => t.columns.map((c) => esc(r[c.key])).join(','))].join('\n');
}
