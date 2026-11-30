import { jsPDF } from "jspdf";
import { formatMoney, formatShortDate, formatTime } from "@/lib/format";

export interface TransactionPdfData {
  id: string;
  amount: number | string;
  direction: "in" | "out";
  txType: string;
  counterpartyName?: string | null;
  counterpartyIban?: string | null;
  bookedAt: string;
  executionDate: string;
  variableSymbol?: string | null;
  constantSymbol?: string | null;
  specificSymbol?: string | null;
  payerReference?: string | null;
  message?: string | null;
  accountName?: string | null;
  accountIban?: string | null;
  clientName?: string | null;
}

export function generatePaymentPdf(data: TransactionPdfData) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageW = 210;
  const marginL = 20;
  const marginR = pageW - 20;

  // Odstránenie diakritiky pre spoľahlivú kompatibilitu štandardných PDF fontov
  const strip = (str: string | null | undefined): string => {
    if (!str) return "";
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  };

  // 1. Horná hlavička - Ľavá strana
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(17, 18, 22);
  doc.text("Detail pohybu", marginL, 26);

  doc.setFontSize(10.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 115, 125);
  doc.text("IBAN:   ", marginL, 34);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(17, 18, 22);
  doc.text(data.accountIban || "SK4111000000002936081708", marginL + 15, 34);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 115, 125);
  doc.text("Nazov uctu: ", marginL, 40);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(17, 18, 22);
  doc.text(strip(data.clientName || data.accountName || "Klient Tatra banky"), marginL + 23, 40);

  // 1. Horná hlavička - Pravá strana (Logo Tatra banka)
  const boxW = 28;
  const boxH = 22;
  const boxX = marginR - boxW;
  const boxY = 16;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.8);
  doc.rect(boxX, boxY, boxW, boxH);

  // Znaky loga v rámiku
  doc.setFillColor(0, 0, 0);
  doc.polygon([boxX + 6, boxY + 16, boxX + 9, boxY + 6, boxX + 11, boxY + 6, boxX + 8, boxY + 16], "F");
  doc.polygon([boxX + 12, boxY + 16, boxX + 15, boxY + 6, boxX + 17, boxY + 6, boxX + 14, boxY + 16], "F");
  doc.polygon([boxX + 18, boxY + 16, boxX + 22, boxY + 6, boxX + 24, boxY + 6, boxX + 20, boxY + 16], "F");

  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(0, 0, 0);
  doc.text("TATRA BANKA", boxX + boxW / 2, boxY + boxH + 4.5, { align: "center" });

  // 2. Podnadpis sekcie
  let y = 56;
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(17, 18, 22);
  doc.text("Detail pohybu", marginL, y);

  // 3. Zoznam parametrov (ľavý a pravý stĺpec)
  y += 10;
  const colValX = 80;
  const isIncoming = data.direction === "in";

  const rows: [string, string][] = [
    ["Typ platby:", isIncoming ? "Prijata platba" : "Odoslana okamzita platba"],
    ["Ucet:", data.counterpartyIban || "-"],
    ["SWIFT kod banky:", data.counterpartyIban?.startsWith("LT") ? "REVOLT21XXX" : "TATRSKBX"],
    ["Prijemca/Platitel:", strip(data.counterpartyName || "-")],
    ["Datum spracovania:", formatShortDate(data.bookedAt)],
    ["Datum zuctovania:", formatShortDate(data.executionDate)],
    ["Suma:", `${Number(data.amount).toFixed(2).replace(".", ",")} EUR`],
    ["Referencia platitela:", data.payerReference || data.variableSymbol || ""],
    ["Informacia pre prijemcu:", strip(data.message || "")],
    ["Popis transakcie:", `Platba OO261121${data.id.replace(/-/g, "").slice(0, 8)}`],
    ["Referencia banky platitela:", `OO261121${data.id.replace(/-/g, "").slice(0, 8)}`],
    ["Povodna suma:", `${Number(data.amount).toFixed(2).replace(".", ",")} EUR`],
    ["Kurz:", "1"],
    ["Poplatok za spracovanie:", ""],
    ["Zadane cez:", "Mobilna aplikacia"],
  ];

  doc.setFontSize(9);
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(17, 18, 22);
    doc.text(label, marginL, y);

    doc.setFont("helvetica", "normal");
    doc.text(value, colValX, y);
    y += 5.2;
  });

  // 4. Detail výpisu
  y += 4;
  doc.setFont("helvetica", "bold");
  doc.text("Detail vypisu:", marginL, y);

  const txCode = `OO261121${data.id.replace(/-/g, "").slice(0, 8)}`;
  const amtStr = `${Number(data.amount).toFixed(2)}EUR`;
  const valuta = formatShortDate(data.executionDate);

  doc.setFont("courier", "normal");
  doc.setFontSize(8.5);
  doc.text(`Odoslana platba:    ${txCode}`, colValX, y);
  y += 4.2;
  doc.text(`Suma:${amtStr.padEnd(14, " ")} Kurz:1.00000000    Valuta:${valuta}`, colValX, y);
  y += 4.2;
  doc.text(`Banka prijemcu: ${data.counterpartyIban?.startsWith("LT") ? "REVOLT21XXX" : "TATRSKBX"}`, colValX, y);
  y += 4.2;
  doc.text(`Prijemca:   ${data.counterpartyIban || "-"}`, colValX, y);
  y += 4.2;
  doc.text(`            ${strip(data.counterpartyName || "")}`, colValX, y);

  // 5. Spodná deliaca linka a právna doložka
  const footY = 258;
  doc.setDrawColor(210, 212, 218);
  doc.setLineWidth(0.3);
  doc.line(marginL, footY, marginR, footY);

  const now = new Date();
  const timeStr = `${formatShortDate(now.toISOString())} ${formatTime(now.toISOString())}`;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(90, 95, 105);
  doc.text(`MA - ${timeStr}, Tatra banka, a.s., Hodzovo nam. 3, 811 06 Bratislava`, marginL, footY + 5);
  doc.text("ICO: 00686930, DIC: 2020408522", marginL, footY + 9);
  doc.text("Obchodny register Mestskeho sudu Bratislava III, oddiel Sa, vlozka c. 71/B", marginL, footY + 13);
  doc.text("Vypis je urceny len pre informativne ucely, nie je pouzitelny pre pravne ucely.", marginL, footY + 18);

  // Stiahnutie súboru
  doc.save(`potvrdenie-platby-${data.id.slice(0, 8)}.pdf`);
}

