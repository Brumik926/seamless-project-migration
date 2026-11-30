import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { 
  Repeat, 
  UserPlus, 
  FileDown, 
  CreditCard, 
  XCircle, 
  CheckCircle2, 
  Clock, 
  Share2, 
  Copy 
} from "lucide-react";
import { 
  accountsQuery, 
  profileQuery, 
  qk, 
  recipientsQuery, 
  transactionQuery, 
  useBankMutation, 
  useInvalidateMoney 
} from "@/hooks/use-bank";
import { PageHeader } from "@/components/bank/PageHeader";
import { Money } from "@/components/bank/Money";
import { DetailRow } from "@/components/bank/rows";
import { BottomSheet } from "@/components/bank/BottomSheet";
import { TextField } from "@/components/bank/fields";
import { Button } from "@/components/ui/button";
import { formatIban } from "@/lib/iban";
import { formatShortDate } from "@/lib/format";
import { bankErrorMessage } from "@/lib/errors";
import { generatePaymentPdf } from "@/lib/export-pdf";
import { cancelScheduledPayment, createRecipient } from "@/services/bank";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/transakcia/$id")({
  head: () => ({
    meta: [
      { title: "Detail pohybu – Tatra banka" },
      { name: "description", content: "Podrobnosti transakcie: suma, protistrana, symboly a správa." },
      { property: "og:title", content: "Detail pohybu – Tatra banka" },
      { property: "og:description", content: "Podrobnosti transakcie v mobilnom bankovníctve Tatra banka." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(transactionQuery(params.id)),
      queryClient.ensureQueryData(accountsQuery),
      queryClient.ensureQueryData(recipientsQuery),
      queryClient.ensureQueryData(profileQuery),
    ]),
  errorComponent: () => (
    <div className="bank-section min-h-dvh">
      <PageHeader title="Detail pohybu" back="/pohyby" />
      <p className="px-5 text-muted-foreground">Tento pohyb sa nenašiel.</p>
    </div>
  ),
  component: TransactionDetail,
});

export default function TransactionDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const invalidateMoney = useInvalidateMoney();

  const { data: tx } = useSuspenseQuery(transactionQuery(id));
  const { data: accounts } = useSuspenseQuery(accountsQuery);
  const { data: recipients } = useSuspenseQuery(recipientsQuery);
  const { data: profile } = useSuspenseQuery(profileQuery);

  const [requestSheetOpen, setRequestSheetOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const account = accounts.find((a) => a.id === tx.account_id);
  const incoming = tx.direction === "in";
  const canRepeat = !incoming && !!tx.counterparty_iban && tx.tx_type !== "card";
  const isAlreadyRecipient = recipients.some((r) => r.iban === tx.counterparty_iban);
  const canSaveRecipient = !!tx.counterparty_iban && tx.tx_type !== "card" && !isAlreadyRecipient;

  const swift = tx.counterparty_iban?.startsWith("LT") ? "REVOLT21XXX" : "TATRSKBX";
  const txRef = `OO261121${tx.id.replace(/-/g, "").slice(0, 8)}`;

  const saveRecipient = useBankMutation(
    () => createRecipient({ name: tx.counterparty_name, iban: tx.counterparty_iban ?? "" }),
    [qk.recipients],
  );

  async function cancel() {
    setCancelling(true);
    try {
      const ok = await cancelScheduledPayment(tx.id);
      if (ok) toast.success("Naplánovaná platba bola zrušená");
      else toast.error("Platbu už nie je možné zrušiť");
      await Promise.all([invalidateMoney(), qc.invalidateQueries({ queryKey: qk.transaction(tx.id) })]);
    } catch (e) {
      toast.error(bankErrorMessage(e));
    } finally {
      setCancelling(false);
    }
  }

  function handleExportPdf() {
    try {
      generatePaymentPdf({
        id: tx.id,
        amount: tx.amount,
        direction: tx.direction,
        txType: tx.tx_type,
        counterpartyName: tx.counterparty_name,
        counterpartyIban: tx.counterparty_iban,
        bookedAt: tx.booked_at,
        executionDate: tx.execution_date,
        variableSymbol: tx.variable_symbol,
        constantSymbol: tx.constant_symbol,
        specificSymbol: tx.specific_symbol,
        payerReference: tx.payer_reference,
        message: tx.message,
        accountName: account?.name,
        accountIban: account?.iban,
        clientName: profile?.full_name,
      });
      toast.success("Potvrdenie o platbe bolo stiahnuté");
    } catch (err) {
      toast.error("Nepodarilo sa vygenerovať PDF");
      console.error(err);
    }
  }

  return (
    <div className="flex flex-col gap-4 animate-page-in px-4 pt-2">
      <PageHeader title="Detail pohybu" back="/pohyby" />

      {/* 1. Meno protistrany a suma */}
      <div className="pt-2">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {tx.counterparty_name || "Platba"}
        </h2>
        <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Suma
        </p>
        <div className="mt-1 flex items-baseline gap-2">
          <span className={cn("text-4xl font-extrabold tracking-tight tabular-nums", incoming ? "text-positive" : "text-negative")}>
            {incoming ? "+ " : "- "}
            {Number(tx.amount).toFixed(2).replace(".", ",")}
          </span>
          <span className={cn("text-xl font-bold", incoming ? "text-positive" : "text-negative")}>
            EUR
          </span>
        </div>
      </div>

      {/* 2. Štyri akčné dlaždice */}
      <div className="grid grid-cols-4 gap-2 pt-2">
        {/* Duplikovať platbu */}
        {canRepeat ? (
          <Link
            to="/platba"
            search={{ repeat: tx.id }}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card p-2.5 text-center transition-all active:scale-95"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-field text-primary">
              <Repeat className="h-6 w-6" />
            </div>
            <span className="text-[11px] font-medium leading-tight text-foreground">
              Duplikovať platbu
            </span>
          </Link>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card/60 p-2.5 text-center opacity-40">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-field text-muted-foreground">
              <Repeat className="h-6 w-6" />
            </div>
            <span className="text-[11px] font-medium leading-tight text-muted-foreground">
              Duplikovať platbu
            </span>
          </div>
        )}

        {/* Pridať príjemcu */}
        <button
          type="button"
          disabled={!canSaveRecipient || saveRecipient.isPending}
          onClick={() =>
            saveRecipient.mutate(undefined, {
              onSuccess: () => toast.success("Príjemca uložený"),
              onError: (e) => toast.error(bankErrorMessage(e)),
            })
          }
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-2xl bg-card p-2.5 text-center transition-all active:scale-95",
            !canSaveRecipient && "opacity-40"
          )}
        >
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-field text-primary">
            <UserPlus className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-medium leading-tight text-foreground">
            {isAlreadyRecipient ? "Uložený príjemca" : "Pridať príjemcu"}
          </span>
        </button>

        {/* Exportovať do PDF */}
        <button
          type="button"
          onClick={handleExportPdf}
          className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card p-2.5 text-center transition-all active:scale-95"
        >
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-field text-primary font-bold text-xs">
            PDF
          </div>
          <span className="text-[11px] font-medium leading-tight text-foreground">
            Exportovať do PDF
          </span>
        </button>

        {/* Vyžiadať platbu */}
        <button
          type="button"
          onClick={() => setRequestSheetOpen(true)}
          className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card p-2.5 text-center transition-all active:scale-95"
        >
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-field text-primary">
            <CreditCard className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-medium leading-tight text-foreground">
            Vyžiadať platbu
          </span>
        </button>
      </div>

      {/* 3. Podrobný súpis detailov transakcie */}
      <section className="mt-2 divide-y divide-border/50 border-t border-border/50">
        <DetailRow label="SWIFT kód banky" value={swift} />
        <DetailRow label="Dátum spracovania" value={formatShortDate(tx.booked_at)} />
        <DetailRow label="Dátum zúčtovania" value={formatShortDate(tx.execution_date)} />
        <DetailRow label="Popis transakcie" value={`Platba ${txRef}`} />
        <DetailRow 
          label="Spôsob spracovania" 
          value={incoming ? "SEPA prijatá platba" : "Odoslaná okamžitá platba"} 
        />
        <DetailRow label="Zadaná cez" value="Mobilná aplikácia" />
        <DetailRow 
          label="Referencia platiteľa" 
          value={tx.payer_reference || tx.variableSymbol || "Neuvedené"} 
        />
        <DetailRow label="Referencia banky platiteľa" value={txRef} />
        <DetailRow 
          label="Informácia pre príjemcu" 
          value={tx.message || "Neuvedené"} 
        />
        <DetailRow 
          label="Detail papierového výpisu" 
          value={`Pohyb č. ${tx.id.slice(0, 8)}`} 
        />
      </section>

      {/* Zrušenie naplánovanej platby ak existuje */}
      {tx.status === "scheduled" && (
        <Button variant="bankDanger" size="xl" disabled={cancelling} onClick={cancel} className="mt-4">
          <XCircle /> {cancelling ? "Ruším…" : "Zrušiť naplánovanú platbu"}
        </Button>
      )}

      {/* Spodný hárok pre vyžiadanie platby */}
      <BottomSheet open={requestSheetOpen} onOpenChange={setRequestSheetOpen} title="Vyžiadať platbu">
        <div className="flex flex-col gap-4 py-2">
          <p className="text-sm text-muted-foreground">
            Zdieľajte platobné údaje s priateľmi alebo obchodným partnerom.
          </p>
          <div className="rounded-2xl bg-field p-4 text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Požadovaná suma</p>
            <p className="mt-1 text-3xl font-extrabold text-foreground tabular-nums">
              {Number(tx.amount).toFixed(2).replace(".", ",")} EUR
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Účet: <span className="font-mono text-foreground">{formatIban(account?.iban || "")}</span>
            </p>
          </div>
          <Button
            variant="bank"
            size="xl"
            onClick={async () => {
              const text = `Ahoj, posielam platobné údaje na úhradu sumy ${Number(tx.amount).toFixed(2)} EUR na účet ${formatIban(account?.iban || "")}.`;
              if (navigator.share) {
                await navigator.share({ title: "Žiadosť o platbu", text });
              } else {
                await navigator.clipboard.writeText(text);
                toast.success("Platobné údaje skopírované do schránky");
              }
              setRequestSheetOpen(false);
            }}
          >
            <Share2 className="mr-2 h-5 w-5" /> Zdieľať žiadosť
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
           <UserPlus /> Uložiť príjemcu
          </Button>
        ) : null}
        {canRepeat ? (
          <Button variant="bankOutline" size="xl" onClick={() => setTemplateOpen(true)}>
            <FileText /> Vytvoriť šablónu
          </Button>
        ) : null}
        <Button variant="bankGhost" size="xl" onClick={share}>
          <Share2 /> Zdieľať potvrdenie
        </Button>
      </section>

      <BottomSheet open={templateOpen} onOpenChange={setTemplateOpen} title="Nová šablóna">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = templateName.trim();
            if (!name) return void toast.error("Zadajte názov šablóny");
            saveTemplate.mutate(name.slice(0, 60), {
              onSuccess: () => {
                toast.success("Šablóna uložená");
                setTemplateOpen(false);
                navigate({ to: "/prijemcovia", search: { tab: "sablony" } });
              },
              onError: (err) => toast.error(bankErrorMessage(err)),
            });
          }}
          className="flex flex-col gap-4"
        >
          <TextField id="tpl-name" label="Názov šablóny" maxLength={60} value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
          <Button type="submit" variant="bank" size="xl" disabled={saveTemplate.isPending}>
            Uložiť šablónu
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
