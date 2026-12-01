import { formatMoney, formatShortDate, formatTime } from "@/lib/format";
import { txTypeLabel } from "@/lib/categories";
import type { transactionPdfData } from "@/lib/transaction-detail";

export type TransactionPdfData = ReturnType<typeof transactionPdfData>;

let fontPromise: Promise<string> | undefined;
function loadFont() {
  fontPromise ??= fetch("/fonts/Roboto-Regular.ttf").then(async (response) => {
    if (!response.ok) throw new Error("PDF písmo sa nepodarilo načítať.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }).catch((error: unknown) => {
    fontPromise = undefined;
    throw error;
  });
  return fontPromise;
}

const STATUS: Record<string, string> = {
  completed: "Zaúčtovaná", scheduled: "Naplánovaná", failed: "Zlyhala", cancelled: "Zrušená",
};

/** A4 layout inspired by the supplied sample, explicitly a simulator export. */
export async function buildPaymentPdf(data: TransactionPdfData, font: string, generatedAt = new Date()) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.addFileToVFS("Roboto-Regular.ttf", font);
  doc.addFont("Roboto-Regular.ttf", "Roboto", "normal");
  doc.setFont("Roboto", "normal");
  doc.setProperties({ title: "Detail pohybu – simulované prostredie", subject: data.id, author: "Bankový simulátor" });

  function footer() {
    doc.setFontSize(8);
    doc.line(20, 263, 190, 263);
    doc.text("SIMULOVANÉ PROSTREDIE – nejde o potvrdenie vydané skutočnou bankou.", 20, 269);
    doc.text("Žiadne reálne finančné prostriedky sa nepohybujú. Len na testovacie účely.", 20, 274);
    doc.text(`Vygenerované: ${formatShortDate(generatedAt)} ${formatTime(generatedAt)}`, 20, 280);
    doc.text(`Strana ${doc.getNumberOfPages()}`, 190, 280, { align: "right" });
  }

  doc.setFontSize(22);
  doc.text("Detail pohybu", 20, 26);
  // Independent V mark, not the bank's official trademark.
  doc.rect(168, 16, 22, 22);
  doc.setLineWidth(1.2);
  doc.line(172, 21, 179, 33);
  doc.line(179, 33, 186, 21);
  doc.setLineWidth(0.2);
  doc.setFontSize(8);
  doc.text("SIMULÁTOR", 179, 43, { align: "center" });
  doc.setFontSize(10);
  doc.text(`IBAN: ${data.accountIban ?? "Neuvedené"}`, 20, 35);
  const accountLines = doc.splitTextToSize(`Názov účtu: ${data.accountName ?? "Neuvedené"}`, 135) as string[];
  doc.text(accountLines, 20, 41);
  let y = 47 + accountLines.length * 5;
  const ownerLines = doc.splitTextToSize(`Majiteľ účtu: ${data.clientName ?? "Neuvedené"}`, 170) as string[];
  doc.text(ownerLines, 20, y);
  y += ownerLines.length * 5 + 8;

  const rows: [string, string][] = [
    ["Typ platby:", txTypeLabel(data.txType, data.direction)],
    ["Stav pohybu:", STATUS[data.status] ?? data.status],
    ["Účet:", data.counterpartyIban ?? "Neuvedené"],
    ["SWIFT kód banky:", "Neuvedené"],
    ["Príjemca/Platiteľ:", data.counterpartyName || "Neuvedené"],
    ["Dátum spracovania:", data.status === "completed" ? formatShortDate(data.bookedAt) : "Nezaúčtované"],
    ["Dátum zúčtovania:", data.status === "completed" ? formatShortDate(data.executionDate) : "Nezaúčtované"],
    ["Dátum splatnosti:", formatShortDate(data.executionDate)],
    ["Suma:", `${data.direction === "in" ? "+" : "−"} ${formatMoney(data.amount, data.currency)}`],
    ["Variabilný symbol:", data.variableSymbol ?? ""],
    ["Špecifický symbol:", data.specificSymbol ?? ""],
    ["Konštantný symbol:", data.constantSymbol ?? ""],
    ["Referencia platiteľa:", data.payerReference ?? ""],
    ["Informácia pre príjemcu:", data.message ?? ""],
    ["Popis transakcie:", txTypeLabel(data.txType, data.direction)],
    ["Identifikátor transakcie:", data.id],
    ["Referencia banky platiteľa:", "Neuvedené"],
    ["Pôvodná suma:", formatMoney(data.amount, data.currency)],
    ["Kurz:", "Neuvedené"],
    ["Poplatok za spracovanie:", "Neuvedené"],
    ["Zadané cez:", "Bankový simulátor"],
  ];
  doc.setFontSize(9);
  for (const [label, value] of rows) {
    const lines = doc.splitTextToSize(value || "—", 104) as string[];
    const height = Math.max(6, lines.length * 4.5 + 2);
    if (y + height > 253) { footer(); doc.addPage(); doc.setFontSize(9); y = 25; }
    doc.text(label, 20, y);
    doc.text(lines, 86, y);
    y += height;
  }
  if (y + 33 > 253) { footer(); doc.addPage(); y = 25; }
  doc.setFontSize(9);
  doc.text("Detail výpisu:", 20, y + 5);
  const statement = doc.splitTextToSize([
    `Pohyb: ${data.id}`,
    `Suma: ${formatMoney(data.amount, data.currency)}; Stav: ${STATUS[data.status] ?? data.status}`,
    `${data.direction === "in" ? "Platiteľ" : "Príjemca"}: ${data.counterpartyName}`,
    `Účet: ${data.counterpartyIban ?? "Neuvedené"}`,
  ].join("\n"), 104) as string[];
  for (const line of statement) {
    y += 5;
    if (y > 253) { footer(); doc.addPage(); doc.setFontSize(9); y = 25; }
    doc.text(line, 86, y);
  }
  footer();
  return doc;
}

export async function generatePaymentPdf(data: TransactionPdfData) {
  const doc = await buildPaymentPdf(data, await loadFont());
  doc.save(`potvrdenie-platby-${data.id}.pdf`);
}