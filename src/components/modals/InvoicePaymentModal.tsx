import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CreditCard, AlertCircle, Calendar as CalendarIcon } from "lucide-react";
import { useState, useEffect } from "react";
import { format, parseISO, startOfDay, isBefore } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useInvoicePayment, InvoiceItem } from "@/hooks/useInvoicePayment";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";

interface InvoicePaymentModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceData: {
    categoryId: string;
    categoryName: string;
    items: InvoiceItem[];
    dueDate: string;
    amount: number;
    totalPaid?: number;
  } | null;
  onSuccess?: () => void;
}

export function InvoicePaymentModal({ isOpen, onOpenChange, invoiceData, onSuccess }: InvoicePaymentModalProps) {
  const [partialPaymentAmount, setPartialPaymentAmount] = useState("");
  const [isCreatingRollover, setIsCreatingRollover] = useState(true);
  const [paymentDate, setPaymentDate] = useState<Date>(new Date());
  const [showSuccess, setShowSuccess] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const { payInvoice, isLoading } = useInvoicePayment(async () => {
    setShowSuccess(true);
    await new Promise(resolve => setTimeout(resolve, 1500));
    setShowSuccess(false);
    onOpenChange(false);
    onSuccess?.();
    setIsProcessing(false);
  });

  useEffect(() => {
    if (isOpen && invoiceData) {
      const remaining = Math.max(0, invoiceData.amount - (invoiceData.totalPaid || 0));
      setPartialPaymentAmount(remaining.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
      setIsCreatingRollover(remaining > 0);
      setPaymentDate(new Date());
      setIsProcessing(false); // Reseta o estado ao abrir
    }
  }, [isOpen, invoiceData]);

  const handlePayment = () => {
    if (!invoiceData) return;
    setIsProcessing(true); // Ativa o bloqueio imediatamente
    const amountPaid = parseFloat(partialPaymentAmount.replace(/[^\d,]/g, "").replace(",", ".")) || 0;
    
    payInvoice({
      invoiceId: invoiceData.categoryId,
      categoryName: invoiceData.categoryName,
      totalAmount: invoiceData.amount,
      amountPaid,
      paymentDate: paymentDate,
      items: invoiceData.items,
      dueDate: invoiceData.dueDate,
      createRollover: isCreatingRollover,
      previouslyPaid: invoiceData.totalPaid
    });
  };

  if (!invoiceData) return null;

  const totalPaid = invoiceData.totalPaid || 0;
  const remainingToPay = Math.max(0, invoiceData.amount - totalPaid);
  const currentPaymentAmount = parseFloat(partialPaymentAmount.replace(/[^\d,]/g, "").replace(",", ".")) || 0;
  
  const isOverdue = isBefore(startOfDay(parseISO(invoiceData.dueDate)), startOfDay(new Date()));
  const showRolloverOption = currentPaymentAmount < remainingToPay && isOverdue;

  const isBusy = isLoading || isProcessing;

  const formatCurrency = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => !isBusy && onOpenChange(open)}>
      <DialogContent
        className="w-[calc(100%-20px)] sm:max-w-lg rounded-lg"
        onInteractOutside={(e) => {
          if (isBusy) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            Pagamento da Fatura
          </DialogTitle>
          <DialogDescription>
            Pague o valor total ou parcial da fatura do cartão <strong>{invoiceData.categoryName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="bg-muted p-3 rounded-lg border">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Vencimento</span>
              <span className="text-sm font-medium">
                {invoiceData.dueDate ? format(parseISO(invoiceData.dueDate), 'dd/MM/yyyy') : '-'}
              </span>
            </div>
            <div className="flex justify-between items-center mt-1">
              <span className="text-sm text-muted-foreground">Total da Fatura</span>
              <span className="text-lg font-bold">
                {formatCurrency(invoiceData.amount)}
              </span>
            </div>
            {totalPaid > 0 && (
              <div className="flex justify-between items-center mt-1 border-t pt-1 border-dashed">
                <span className="text-sm text-muted-foreground">Total já pago</span>
                <span className="text-sm font-medium text-green-600">-{formatCurrency(totalPaid)}</span>
              </div>
            )}
             <div className="flex justify-between items-center mt-1 border-t pt-1">
                <span className="text-sm font-medium">Restante</span>
                <span className="text-base font-bold text-primary">{formatCurrency(remainingToPay)}</span>
              </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="payment-amount">Valor a Pagar</Label>
              <Input
                id="payment-amount"
                type="text"
                inputMode="numeric"
                value={partialPaymentAmount}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "");
                  const formatted = (Number(value) / 100).toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  });
                  setPartialPaymentAmount(formatted);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label>Data do Pagamento</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("justify-start text-left font-normal", !paymentDate && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {paymentDate ? format(paymentDate, "dd/MM/yyyy") : "Selecione"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={paymentDate} onSelect={(d) => d && setPaymentDate(d)} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="flex items-center gap-2 text-amber-600 text-xs bg-amber-50 dark:bg-amber-950/30 dark:text-amber-400 p-3 rounded-lg border border-amber-200 dark:border-amber-800">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>
              O pagamento confirmará {invoiceData.items.length} lançamentos desta fatura.
            </span>
          </div>

          {showRolloverOption && (
            <div className="flex items-center space-x-2 pt-2 border-t mt-4">
              <Switch
                id="create-rollover"
                checked={isCreatingRollover}
                onCheckedChange={setIsCreatingRollover}
              />
              <Label htmlFor="create-rollover" className="text-sm cursor-pointer">
                Lançar saldo restante na próxima fatura?
              </Label>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
            Cancelar
          </Button>
          <Button
            onClick={handlePayment}
            disabled={isBusy || currentPaymentAmount <= 0}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {isBusy ? "Processando..." : "Confirmar Pagamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <FinancialLoadingOverlay
        isSaving={isBusy}
        isSuccess={showSuccess}
        text="PROCESSANDO PAGAMENTO..."
        successText="PAGAMENTO REALIZADO!"
      />
    </>
  );
}