import { formatCurrency, formatDate, formatMonth } from "@/lib/format";
import type { Entry, MonthlyReport } from "@/lib/types";

const statusLabels: Record<Entry["status"], string> = {
  pending: "Pendente",
  paid: "Pago",
  received: "Recebido",
};

export function installmentLabel(entry: Entry): string {
  return entry.installment_number && entry.installment_total
    ? `Parcela ${entry.installment_number}/${entry.installment_total}`
    : "";
}

/** Meses sem nenhum lançamento ficam fora da conta: neles o app ainda não era usado ou nada foi anotado. */
export function averageMonthlyExpense(reports: MonthlyReport[]): number {
  if (!reports.length) return 0;
  return Math.round(reports.reduce((sum, item) => sum + item.expense_cents, 0) / reports.length);
}

function csvCell(value: string): string {
  // Planilhas executam como fórmula o texto que começa com estes caracteres.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function buildCsv(entries: Entry[]): string {
  const rows = [
    ["Mês", "Data", "Tipo", "Descrição", "Categoria", "Situação", "Parcela", "Valor"],
    ...entries.map((entry) => [
      entry.reference_month,
      entry.due_date ?? "",
      entry.kind === "income" ? "Receita" : "Despesa",
      entry.description,
      entry.category,
      statusLabels[entry.status],
      installmentLabel(entry),
      (entry.amount_cents / 100).toFixed(2).replace(".", ","),
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(";")).join("\n");
}

export interface ReportSummary {
  fromMonth: string;
  toMonth: string;
  income: number;
  expense: number;
  monthlyAverage: number;
}

/** As bibliotecas de PDF são grandes, então só são baixadas quando alguém exporta. */
export async function saveReportPdf(entries: Entry[], summary: ReportSummary): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const { fromMonth, toMonth, income, expense, monthlyAverage } = summary;
  const pdf = new jsPDF();
  pdf.setFontSize(18);
  pdf.text("Relatório financeiro", 14, 18);
  pdf.setFontSize(10);
  pdf.setTextColor(90);
  pdf.text(`${formatMonth(fromMonth)} a ${formatMonth(toMonth)}`, 14, 25);
  pdf.setTextColor(20);
  pdf.text(`Receitas: ${formatCurrency(income)}`, 14, 35);
  pdf.text(`Despesas: ${formatCurrency(expense)}`, 14, 41);
  pdf.text(`Resultado: ${formatCurrency(income - expense)}`, 14, 47);
  pdf.text(`Média mensal de gastos: ${formatCurrency(monthlyAverage)}`, 14, 53);
  autoTable(pdf, {
    startY: 61,
    head: [["Data", "Tipo", "Descrição", "Categoria", "Situação", "Valor"]],
    body: entries.map((entry) => {
      const installment = installmentLabel(entry);
      return [
        formatDate(entry.due_date),
        entry.kind === "income" ? "Receita" : "Despesa",
        installment ? `${entry.description} (${installment})` : entry.description,
        entry.category,
        statusLabels[entry.status],
        formatCurrency(entry.amount_cents),
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [23, 35, 29] },
    alternateRowStyles: { fillColor: [246, 247, 243] },
  });
  pdf.save(`relatorio-${fromMonth}-a-${toMonth}.pdf`);
}
