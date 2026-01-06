import { useAuth } from "@/contexts/AuthContext";
import { useFinancialAction } from "@/hooks/useFinancialAction";
import { supabase } from "@/lib/supabase";
import { addDays, addMonths, addWeeks, addYears, format, isAfter, isBefore, parseISO, startOfDay, subDays } from "date-fns";
import { toast } from "sonner";

export interface InvoiceItem {
  id: string;
  description: string | null;
  amount: number;
  next_execution_date: string;
  frequency?: string;
  occurrences?: number | null;
  remaining_occurrences?: number | null;
  is_active: boolean;
  installment_number?: number | null;
  transaction_group_id?: string | null;
  [key: string]: any;
}

export interface InvoicePaymentParams {
  invoiceId: string;
  categoryName: string;
  totalAmount: number;
  amountPaid: number;
  paymentDate: Date;
  items: InvoiceItem[];
  dueDate: string;
  createRollover?: boolean;
  previouslyPaid?: number;
}

export function useInvoicePayment(onSuccess?: () => void) {
  const { user } = useAuth();
  const { execute, isLoading, hasError, isSuccess } = useFinancialAction();

  const payInvoice = (params: InvoicePaymentParams) => {
    const {
      invoiceId,
      categoryName,
      totalAmount,
      amountPaid,
      paymentDate,
      items,
      dueDate,
      createRollover = true,
      previouslyPaid = 0
    } = params;

    if (!user) {
      toast.error("Usuário não autenticado.");
      return;
    }

    if (amountPaid <= 0) {
      toast.error("O valor do pagamento deve ser maior que zero.");
      return;
    }

    const remainingBalance = totalAmount - (previouslyPaid + amountPaid);
    const isSettled = remainingBalance <= 0.01;
    const isPartial = !isSettled;

    execute({
      loadingText: "PROCESSANDO FATURA...",
      action: async () => {
        const itemsSummary = items.map((i) => i.description).join(", ");
        const paymentDateStr = format(paymentDate, 'yyyy-MM-dd');

        // 1. Registrar a transação do pagamento
        const { data: paymentTransaction, error: paymentError } = await supabase.from('transactions').insert({
          user_id: user.id,
          description: `Pagamento fatura ${categoryName}${isPartial ? " (Parcial)" : ""}. Ref: ${itemsSummary}`,
          amount: amountPaid,
          type: 'expense',
          date: paymentDateStr,
          expense_category_id: invoiceId,
          paid_items_details: items,
        }).select().single();

        if (paymentError) throw paymentError;
        if (!paymentTransaction) throw new Error("Falha ao criar o registro do pagamento.");

        // Se o pagamento for total, desativa os itens da fatura.
        if (isSettled) {
            const updates = items.map(async (item) => {
              let nextDate: Date | null = null;
              let isActive = item.is_active;
              let remaining = item.remaining_occurrences;
    
              if (item.next_execution_date) {
                const currentNext = parseISO(item.next_execution_date);
                if (item.frequency === 'monthly') nextDate = addMonths(currentNext, 1);
                else if (item.frequency === 'weekly') nextDate = addWeeks(currentNext, 1);
                else if (item.frequency === 'daily') nextDate = addDays(currentNext, 1);
                else if (item.frequency === 'yearly') nextDate = addYears(currentNext, 1);
                else nextDate = null;
              }
    
              if (remaining !== null && remaining !== undefined) {
                remaining = remaining - 1;
                if (remaining <= 0) {
                  isActive = false;
                  nextDate = null;
                }
              } else if (item.frequency === 'once') {
                isActive = false;
                nextDate = null;
              }
    
              return supabase.from('scheduled_transactions').update({
                is_active: isActive,
                remaining_occurrences: remaining,
                next_execution_date: nextDate ? format(nextDate, 'yyyy-MM-dd') : null
              }).eq('id', item.id);
            });
    
            await Promise.all(updates);
        } else if (isPartial && remainingBalance > 0.01 && createRollover) {
          // Para pagamentos parciais, a lógica de rotativo é acionada apenas se a data de fechamento já passou.
          const invoiceDueDate = startOfDay(parseISO(dueDate));
          const today = startOfDay(new Date());

          const { data: card } = await supabase.from('expense_categories').select('closing_days').eq('id', invoiceId).single();
          const closingDate = subDays(invoiceDueDate, card?.closing_days || 7);

          // Apenas cria o rotativo se o pagamento parcial for feito APÓS a data de fechamento da fatura.
          // Se for antes, a fatura permanece aberta para receber mais pagamentos ou compras.
          if (isAfter(today, closingDate)) {
            const nextInvoiceDate = addMonths(invoiceDueDate, 1);
            const description = `Saldo rotativo fatura ${categoryName}`;

            // Desativa os itens antigos, pois o saldo será lançado na próxima fatura
            await supabase.from('scheduled_transactions').update({ is_active: false }).in('id', items.map(i => i.id));

            // Cria o novo lançamento de rotativo
            const { error: rolloverError } = await supabase.from('scheduled_transactions').insert({
              user_id: user.id,
              description: description,
              amount: remainingBalance,
              type: 'expense',
              frequency: 'once',
              is_active: true,
              start_date: format(nextInvoiceDate, 'yyyy-MM-dd'),
              next_execution_date: format(nextInvoiceDate, 'yyyy-MM-dd'),
              expense_category_id: invoiceId,
              created_by_transaction_id: paymentTransaction.id,
            });
            if (rolloverError) throw rolloverError;
          }
        }
      },
      onSuccess: () => {
        toast.success(`Pagamento de ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(amountPaid)} registrado!`);
        onSuccess?.();
      },
      errorMessage: "Erro ao processar pagamento da fatura."
    });
  };

  return { payInvoice, isLoading, hasError, isSuccess };
}