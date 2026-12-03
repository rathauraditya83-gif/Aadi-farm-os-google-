/**
 * Report export helpers — CSV, JSON, PDF, and print.
 * All run entirely offline in the browser.
 */

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatINR } from "@/lib/format";
import type { KpiSummary } from "./analytics";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCSV(rows: Record<string, unknown>[], filename: string) {
  if (rows.length === 0) {
    saveBlob(new Blob([""], { type: "text/csv" }), filename);
    return;
  }
  const headers = Object.keys(rows[0]);
  const body = rows.map((r) => headers.map((h) => csvEscape(r[h])).join(",")).join("\n");
  const csv = headers.join(",") + "\n" + body;
  saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
}

export function exportJSON(data: unknown, filename: string) {
  saveBlob(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    filename,
  );
}

export interface PdfReportInput {
  title: string;
  subtitle: string;
  kpis: KpiSummary;
  sections: {
    heading: string;
    columns: string[];
    rows: (string | number)[][];
  }[];
}

export function exportPDF(input: PdfReportInput, filename: string) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const drawHeader = () => {
    // Terracotta band
    doc.setFillColor(168, 81, 46);
    doc.rect(0, 0, pageW, 72, "F");
    // Circular gold "leaf" logo mark
    doc.setFillColor(184, 137, 58);
    doc.circle(48, 36, 16, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("A", 48, 40, { align: "center" });
    // Brand text
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("Aadi FarmOS", 76, 34);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Har Kisan Ka Digital Saathi", 76, 50);
    doc.setFontSize(9);
    doc.text(new Date().toLocaleString("en-IN"), pageW - 40, 34, { align: "right" });
  };

  const drawFooter = () => {
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setDrawColor(230, 218, 200);
      doc.setLineWidth(0.5);
      doc.line(40, pageH - 32, pageW - 40, pageH - 32);
      doc.setFontSize(8);
      doc.setTextColor(122, 110, 98);
      doc.setFont("helvetica", "normal");
      doc.text("Aadi FarmOS — Offline farm ledger", 40, pageH - 18);
      doc.text(`Page ${i} of ${pageCount}`, pageW - 40, pageH - 18, { align: "right" });
    }
  };

  drawHeader();

  doc.setTextColor(30, 27, 22);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(input.title, 40, 104);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 82, 74);
  doc.text(input.subtitle, 40, 120);

  const totalIncome = input.kpis.monthIncome;
  const totalExpense = input.kpis.monthExpense;
  const totalProfit = input.kpis.monthProfit;

  autoTable(doc, {
    startY: 140,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 6, textColor: [42, 33, 26] },
    headStyles: { fillColor: [42, 33, 26], textColor: 255, halign: "left" },
    columnStyles: { 1: { halign: "right" } },
    head: [["Metric", "Value"]],
    body: [
      ["Today's income", formatINR(input.kpis.todayIncome)],
      ["Today's expense", formatINR(input.kpis.todayExpense)],
      ["Today's profit", formatINR(input.kpis.todayProfit)],
      ["Monthly income", formatINR(totalIncome)],
      ["Monthly expense", formatINR(totalExpense)],
      ["Monthly profit", formatINR(totalProfit)],
      ["Outstanding farmer dues", formatINR(input.kpis.outstandingFarmerDues)],
      ["Outstanding labour salary", formatINR(input.kpis.outstandingLabourSalary)],
      ["Running works", String(input.kpis.runningWorks)],
      ["Completed works", String(input.kpis.completedWorks)],
    ],
    didDrawPage: () => {
      // Re-draw header on each new page created by autoTable
      drawHeader();
    },
    margin: { top: 90, bottom: 44 },
  });

  for (const section of input.sections) {
    const doc2 = doc as unknown as { lastAutoTable?: { finalY: number } };
    const startY = (doc2.lastAutoTable?.finalY ?? 148) + 24;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 27, 22);
    doc.text(section.heading, 40, startY);
    autoTable(doc, {
      startY: startY + 8,
      theme: "striped",
      styles: { fontSize: 9, cellPadding: 5, textColor: [42, 33, 26] },
      alternateRowStyles: { fillColor: [249, 240, 227] },
      headStyles: { fillColor: [168, 81, 46], textColor: 255 },
      head: [section.columns],
      body: section.rows,
      didDrawPage: () => drawHeader(),
      margin: { top: 90, bottom: 44 },
    });
  }

  drawFooter();
  doc.save(filename);
}

export function printReport() {
  window.print();
}

