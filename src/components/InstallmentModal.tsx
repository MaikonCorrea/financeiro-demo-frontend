import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Minus, Calculator, CalendarDays, CheckCircle2 } from "lucide-react";
import { format, addMonths, setDate, getDaysInMonth, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn, getAdjustedWorkDay } from "@/lib/utils";

export interface InstallmentItem {
  number: number;
  date: Date;
  amount: number;
}

interface InstallmentModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  totalAmount: number;
  baseDate: Date;
  onConfirm: (installments: InstallmentItem[]) => void;
  paymentDay?: number | null;
  initialCount?: number;
}

export function InstallmentModal({
  isOpen,
  onOpenChange,
  totalAmount,
  baseDate,
  onConfirm,
  paymentDay,
  initialCount
}: InstallmentModalProps) {
  const [count, setCount] = useState(1);
  const [startNextMonth, setStartNextMonth] = useState(false);
  const [installments, setInstallments] = useState<InstallmentItem[]>([]);

  useEffect(() => {
    if (isOpen) {
      setStartNextMonth(false);
      if (initialCount) {
        setCount(initialCount);
      } else {
        setCount(1);
      }
    }
  }, [isOpen, initialCount]);

  useEffect(() => {
    if (isOpen) {
      calculateInstallments(count, startNextMonth);
    }
  }, [totalAmount, count, startNextMonth, isOpen]);

  // Função auxiliar para fixar o dia de pagamento corretamente
  const getPaymentDate = (monthDate: Date, targetDay: number | null | undefined): Date => {
    if (!isValid(monthDate)) return monthDate;
    // Se não tiver dia configurado, usa o dia original da compra
    if (!targetDay) return monthDate;

    // Garante que o dia não estoure o mês (ex: dia 31 em Fevereiro vira dia 28/29)
    const daysInMonth = getDaysInMonth(monthDate);
    const safeDay = Math.min(targetDay, daysInMonth);

    return setDate(monthDate, safeDay);
  };

  const calculateInstallments = (numberOfInstallments: number, isNextMonth: boolean) => {
    const baseAmount = Math.floor((totalAmount / numberOfInstallments) * 100) / 100;
    const remainder = Math.round((totalAmount - baseAmount * numberOfInstallments) * 100) / 100;

    const newInstallments: InstallmentItem[] = [];

    // Define o mês inicial
    const initialMonth = isNextMonth ? addMonths(baseDate, 1) : baseDate;

    for (let i = 0; i < numberOfInstallments; i++) {
      const amount = i === 0 ? baseAmount + remainder : baseAmount;

      // 1. Calcula o mês da parcela
      const currentMonthDate = addMonths(initialMonth, i);
      // 2. Define o dia de vencimento oficial para aquele mês
      const targetDate = getPaymentDate(currentMonthDate, paymentDay);
      // 3. Ajusta a data para o próximo dia útil, se necessário
      const adjustedDate = getAdjustedWorkDay(targetDate);

      newInstallments.push({
        number: i + 1,
        date: adjustedDate,
        amount: parseFloat(amount.toFixed(2)),
      });
    }
    setInstallments(newInstallments);
  };

  const handleCountChange = (increment: boolean) => {
    const newCount = increment ? count + 1 : count - 1;
    if (newCount >= 1 && newCount <= 36) { // Permite descer até 1
      setCount(newCount);
    }
  };

  const updateInstallmentValue = (index: number, newValue: string) => {
    const numericValue = newValue.replace(/\D/g, "");
    const value = Number(numericValue) / 100;
    // if (isNaN(value)) return; // Number("") is 0, so it's fine

    const newInstallments = [...installments];
    newInstallments[index].amount = value;
    setInstallments(newInstallments);
  };

  const currentTotal = installments.reduce((acc, curr) => acc + curr.amount, 0);
  const difference = totalAmount - currentTotal;
  const hasInvalidDate = installments.some((i) => !isValid(i.date));

  // Texto amigável para os botões de data
  const dateOption1 = getAdjustedWorkDay(getPaymentDate(baseDate, paymentDay));
  const dateOption2 = getAdjustedWorkDay(getPaymentDate(addMonths(baseDate, 1), paymentDay));

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md w-[95%] rounded-xl mx-auto p-0 overflow-hidden bg-background border-2">

        <div className="bg-primary/5 p-6 pb-4 border-b">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-center flex flex-col items-center gap-2">
              <span className="flex items-center gap-2 text-primary">
                <Calculator className="h-6 w-6" />
                Opções de Pagamento
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                Total: <span className="font-bold text-foreground">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalAmount)}</span>
              </span>
            </DialogTitle>
          </DialogHeader>

          {/* QUANTAS VEZES */}
          <div className="mt-6 space-y-3">
            <Label className="text-center block text-muted-foreground text-sm uppercase font-bold tracking-wide">
              Quantas parcelas?
            </Label>
            <div className="flex items-center justify-center gap-6 bg-card p-2 rounded-xl border shadow-sm">
              <Button
                variant="outline"
                size="icon"
                className="h-12 w-12 rounded-full border-2"
                onClick={() => handleCountChange(false)}
                disabled={count <= 1}
              >
                <Minus className="h-6 w-6" />
              </Button>

              <div className="text-center w-24">
                <span className="text-4xl font-bold text-primary">{count}x</span>
                {count === 1 && <p className="text-[10px] text-muted-foreground font-bold uppercase">À vista</p>}
              </div>

              <Button
                variant="outline"
                size="icon"
                className="h-12 w-12 rounded-full border-2"
                onClick={() => handleCountChange(true)}
              >
                <Plus className="h-6 w-6" />
              </Button>
            </div>
          </div>

          {/* QUANDO VAI PAGAR */}
          <div className="mt-6 space-y-3">
            <Label className="text-center block text-muted-foreground text-sm uppercase font-bold tracking-wide">
              Primeiro pagamento em:
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant={!startNextMonth ? "default" : "outline"}
                className={cn(
                  "h-auto py-2 px-2 flex flex-col gap-1",
                  !startNextMonth && "border-2 border-primary ring-2 ring-primary/20"
                )}
                onClick={() => setStartNextMonth(false)}
              >
                <span className="text-[10px] font-bold opacity-70 uppercase">Fatura Atual</span>
                <span className="capitalize font-bold text-lg leading-tight">{isValid(dateOption1) ? format(dateOption1, "MMMM", { locale: ptBR }) : "..."}</span>
                <span className="text-xs font-normal">Dia {isValid(dateOption1) ? format(dateOption1, "dd") : "..."}</span>
              </Button>

              <Button
                type="button"
                variant={startNextMonth ? "default" : "outline"}
                className={cn(
                  "h-auto py-2 px-2 flex flex-col gap-1",
                  startNextMonth && "border-2 border-primary ring-2 ring-primary/20"
                )}
                onClick={() => setStartNextMonth(true)}
              >
                <span className="text-[10px] font-bold opacity-70 uppercase">Próxima Fatura</span>
                <span className="capitalize font-bold text-lg leading-tight">{isValid(dateOption2) ? format(dateOption2, "MMMM", { locale: ptBR }) : "..."}</span>
                <span className="text-xs font-normal">Dia {isValid(dateOption2) ? format(dateOption2, "dd") : "..."}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* LISTA */}
        <div className="p-4 bg-muted/30">
          <div className="flex items-center justify-between mb-2 px-1">
            <Label className="text-muted-foreground text-xs uppercase font-bold">Cronograma</Label>
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
          </div>

          <ScrollArea className="h-[180px] w-full rounded-xl border bg-card shadow-sm">
            <div className="divide-y">
              {installments.map((inst, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-3 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex flex-col">
                    <span className="font-bold text-sm capitalize text-foreground flex items-center gap-2">
                      {isValid(inst.date) ? format(inst.date, "MMMM", { locale: ptBR }) : "..."}
                      <span className="text-xs font-normal text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md">
                        {isValid(inst.date) ? format(inst.date, "dd/MM/yyyy") : "..."}
                      </span>
                    </span>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                      Parcela {inst.number} de {count}
                    </span>
                  </div>

                  <div className="relative w-28">
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="pl-2 text-right font-bold h-9 bg-transparent border-transparent hover:border-input focus:border-primary text-base"
                      value={inst.amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                      onChange={(e) => updateInstallmentValue(index, e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>

          {Math.abs(difference) > 0.05 && (
            <div className="mt-3 p-3 bg-destructive/10 text-destructive rounded-lg text-sm text-center border border-destructive/20 font-medium">
              Diferença: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(difference))}
            </div>
          )}
        </div>

        <DialogFooter className="p-4 bg-background border-t">
          <Button
            className="w-full h-14 text-lg font-bold gap-2 rounded-xl shadow-lg hover:shadow-xl transition-all"
            onClick={() => onConfirm(installments)}
            disabled={Math.abs(difference) > 0.05 || hasInvalidDate}
          >
            <CheckCircle2 className="h-6 w-6" />
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}