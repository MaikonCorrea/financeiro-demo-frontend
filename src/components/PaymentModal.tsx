import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, AlertCircle, ArrowUpFromLine } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { usePaymentModal, ScheduledTransaction } from "@/hooks/usePaymentModal";

interface PaymentModalProps {
  transaction: ScheduledTransaction | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function PaymentModal({ transaction, open, onClose, onSuccess }: PaymentModalProps) {
  const {
    paidAmount,
    setPaidAmount,
    paymentDate,
    setPaymentDate,
    isAnticipation,
    setIsAnticipation,
    installmentsToPay,
    setInstallmentsToPay,
    isDifferenceInterest,
    setIsDifferenceInterest,
    showConfirmation,
    setShowConfirmation,
    handlePreSubmit,
    handleFinalSubmit,
    paidAmountNum,
    totalExpected,
    difference,
    canAnticipate,
    isSubmitting,
    hasError,
    isSuccess,
    loadingText,
    successText,
    errorText
  } = usePaymentModal(transaction, onClose, onSuccess);

  if (!transaction) return null;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="w-[calc(100%-20px)] sm:max-w-[425px] rounded-lg">
          <DialogHeader>
            <DialogTitle>Registrar Pagamento</DialogTitle>
            <DialogDescription>
              {transaction.description || "Transação Agendada"}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="flex flex-col gap-2 rounded-md bg-muted/50 p-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Categoria:</span>
                <span className="font-medium">
                  {transaction.type === 'expense' 
                    ? transaction.expense_categories?.name || 'Sem categoria'
                    : transaction.income_categories?.name || 'Sem categoria'}
                </span>
              </div>
              {transaction.people?.name && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Pessoa:</span>
                  <span className="font-medium">{transaction.people.name}</span>
                </div>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="paid-amount">Valor Pago</Label>
              <Input
                id="paid-amount"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={paidAmount}
                onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "");
                    const formatted = (Number(value) / 100).toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                    });
                    setPaidAmount(formatted);
                }}
              />
            </div>

            <div className="grid gap-2">
              <Label>Data do Pagamento</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "justify-start text-left font-normal",
                      !paymentDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {paymentDate ? format(paymentDate, "PPP", { locale: ptBR }) : "Selecione a data"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={paymentDate}
                    onSelect={(date) => date && setPaymentDate(date)}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            {canAnticipate && (
              <div className="border-t pt-4 mt-2 space-y-4">
                <div className="flex items-center space-x-2">
                  <Switch 
                    id="anticipation-mode" 
                    checked={isAnticipation}
                    onCheckedChange={(checked) => {
                      setIsAnticipation(checked);
                      setInstallmentsToPay("1");
                    }}
                  />
                  <Label htmlFor="anticipation-mode" className="cursor-pointer font-medium flex items-center gap-2">
                    <ArrowUpFromLine className="h-4 w-4 text-primary" />
                    Antecipar últimas parcelas
                  </Label>
                </div>

                {isAnticipation && (
                  <div className="pl-2 border-l-2 border-primary/20 ml-1 space-y-3 animate-in fade-in slide-in-from-top-2">
                     <div className="grid gap-2">
                        <Label htmlFor="installments-count">Quantas parcelas deseja pagar (do fim para o começo)?</Label>
                        <Input
                          id="installments-count"
                          type="number"
                          min="1"
                          max={transaction.remaining_occurrences || undefined}
                          value={installmentsToPay}
                          onChange={(e) => setInstallmentsToPay(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Isso descontará {installmentsToPay || 0} parcela(s) do total restante.
                        </p>
                      </div>
                  </div>
                )}
              </div>
            )}
            
            {Math.abs(difference) > 0.01 && (
               <div className={cn(
                 "rounded-md border p-3 flex flex-col gap-2",
                 difference > 0 ? "border-warning bg-warning/10 text-warning" : "border-blue-200 bg-blue-50 text-blue-700"
               )}>
                  <div className="flex gap-2 items-start">
                    <AlertCircle className="h-4 w-4 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-medium">
                        {difference > 0 ? "Valor maior que o previsto" : "Valor menor que o previsto"}
                      </p>
                      <p className="text-xs opacity-90">
                        Previsto: {formatCurrency(totalExpected)}
                      </p>
                      <p className="text-xs opacity-90">
                        Diferença: {formatCurrency(Math.abs(difference))}
                      </p>
                    </div>
                  </div>

                  {difference > 0 && (
                    <div className="flex items-center space-x-2 mt-1 pl-6">
                      <Switch 
                          id="interest-mode" 
                          checked={isDifferenceInterest}
                          onCheckedChange={setIsDifferenceInterest}
                          className="data-[state=checked]:bg-warning"
                      />
                      <Label htmlFor="interest-mode" className="cursor-pointer font-medium text-sm">
                          Registrar diferença como juros?
                      </Label>
                    </div>
                  )}
               </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 sm:gap-2 pt-4 ">
            <Button variant="outline" onClick={handleClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button onClick={handlePreSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Processando..." : "Confirmar Pagamento"}
            </Button>
          </div>
        </DialogContent>
    </Dialog>

      <AlertDialog open={showConfirmation} onOpenChange={setShowConfirmation}>
        <AlertDialogContent className="w-[calc(100%-20px)] sm:max-w-[425px] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Pagamento</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>Você está registrando um {transaction.type === 'income' ? 'recebimento' : 'pagamento'} de <strong>{formatCurrency(paidAmountNum)}</strong>.</p>
                
                {isAnticipation ? (
                  <div className="bg-muted p-3 rounded-md border-l-4 border-primary mt-2">
                    <p><strong>Modo: Antecipação</strong></p>
                    <p>Serão quitadas as <strong>{numInstallments} últimas parcelas</strong>.</p>
                    <p>Restarão: {(transaction.remaining_occurrences || 0) - numInstallments} parcelas.</p>
                  </div>
                ) : (
                  <p className="mt-2">Será dada baixa na parcela atual.</p>
                )}

                <p className="mt-2">Deseja continuar?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={handleFinalSubmit} disabled={isSubmitting}>
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <FinancialLoadingOverlay 
        isSaving={isSubmitting} 
         hasError={hasError}
        isSuccess={isSuccess}
        text={loadingText} 
        successText={successText}
        errorText={errorText}
      />
    </>
  );
}