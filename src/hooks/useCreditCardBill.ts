import { useCallback } from "react";
import { parseISO, format, startOfDay, isAfter, addMonths, setDate, subDays, isBefore, differenceInDays, addDays } from "date-fns";

export interface BillItem {
  id: string;
  amount: number;
  next_execution_date: string | null;
  expense_category_id: string | null;
  is_active: boolean;
  description: string | null;
  type: "income" | "expense";
  // Permite outros campos
  [key: string]: any;
}

export interface BillPayment {
  id: string;
  amount: number;
  expense_category_id: string | null;
  paid_items_details?: any[];
  [key: string]: any;
}

export interface Invoice {
  date: Date;
  key: string; // yyyy-MM
  total: number;
  count: number;
  items: BillItem[];
  partialPaid: number;
  remainingAmount: number;
  isPaid: boolean;
  dueDate: string; // yyyy-MM-dd
}

export function useCreditCardBill(
  scheduledTransactions: BillItem[],
  payments: BillPayment[]
) {
  
  // Função auxiliar para calcular faturas de um cartão específico
  const getInvoices = useCallback((cardId: string): Invoice[] => {
    // Filtra apenas lançamentos ativos deste cartão
    const cardTransactions = (scheduledTransactions || []).filter(
      (t) => t.expense_category_id === cardId && t.type === "expense" && t.is_active
    );

    const groups: Record<string, Invoice> = {};

    cardTransactions.forEach((t) => {
      if (!t.next_execution_date) return;
      const date = parseISO(t.next_execution_date);
      // Agrupa por mês de vencimento (yyyy-MM)
      const key = format(date, "yyyy-MM");

      if (!groups[key]) {
        groups[key] = {
          date: date,
          key: key,
          total: 0,
          count: 0,
          items: [],
          partialPaid: 0,
          remainingAmount: 0,
          isPaid: false,
          dueDate: t.next_execution_date // Pega a data do primeiro item como referência
        };
      }
      groups[key].total += t.amount;
      groups[key].count += 1;
      groups[key].items.push(t);
    });

    // Calcula pagamentos parciais
    Object.values(groups).forEach((group) => {
      const groupItemIds = new Set(group.items.map((t) => t.id));
      let paid = 0;

      (payments || []).forEach((payment) => {
        if (
          payment.expense_category_id === cardId &&
          payment.paid_items_details &&
          Array.isArray(payment.paid_items_details)
        ) {
          // Verifica se este pagamento cobre algum item desta fatura
          const paysItemsInGroup = payment.paid_items_details.some((d: any) =>
            groupItemIds.has(d.id)
          );

          if (paysItemsInGroup) {
            paid += Number(payment.amount);
          }
        }
      });
      
      group.partialPaid = paid;
      group.remainingAmount = Math.max(0, group.total - paid);
      // Considera pago se o restante for insignificante
      group.isPaid = group.remainingAmount < 0.01;
    });

    return Object.values(groups).sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [scheduledTransactions, payments]);

  // Função para obter o resumo do cartão (usado no Dashboard)
  const getCardSummary = useCallback((card: { id: string; payment_day?: number; closing_days?: number }) => {
    const invoices = getInvoices(card.id);
    
    // Calcula dívida total (soma dos restantes de todas as faturas ativas)
    let totalSpent = 0;
    invoices.forEach(inv => {
        totalSpent += inv.remainingAmount;
    });

    // Lógica para determinar a "Fatura Atual" para exibição
    const today = startOfDay(new Date());
    const paymentDay = card.payment_day || 10;
    const closingDays = card.closing_days || 7;

    // 1. Calcula a data de vencimento teórica baseada no dia de hoje
    let displayDueDate = setDate(today, paymentDay);
    const displayClosingDate = subDays(displayDueDate, closingDays);
    
    // Se hoje já passou do fechamento, a fatura "atual" teórica é a do próximo mês
    if (isAfter(today, displayClosingDate)) {
      displayDueDate = addMonths(displayDueDate, 1);
    }

    // 2. Encontra a próxima fatura REAL com saldo devedor
    const nextActiveInvoice = invoices.find(inv => !inv.isPaid);

    // 3. Sincroniza a data de exibição com a fatura real
    if (nextActiveInvoice) {
        const nextBillDate = parseISO(nextActiveInvoice.dueDate);
        
        // Se a fatura real é anterior à calculada (atrasada), mostra ela
        if (isBefore(nextBillDate, displayDueDate)) {
            displayDueDate = nextBillDate;
        }
        // Se a fatura real é muito depois da calculada (significa que a calculada já foi paga), avança
        else if (differenceInDays(nextBillDate, displayDueDate) > 7) {
            displayDueDate = nextBillDate;
        }
    }

    // Verifica status da fatura de exibição
    const isOverdue = nextActiveInvoice && isBefore(parseISO(nextActiveInvoice.dueDate), today);
    const isDueSoon = nextActiveInvoice && !isOverdue && differenceInDays(parseISO(nextActiveInvoice.dueDate), today) <= 3;
    
    // Se não tem fatura ativa próxima à data de exibição, considera paga
    // (A menos que não tenha fatura nenhuma criada ainda, aí é "Zerada")
    const matchingInvoice = invoices.find(inv => Math.abs(differenceInDays(parseISO(inv.dueDate), displayDueDate)) <= 5);
    
    const isFullyPaid = !matchingInvoice || matchingInvoice.isPaid;
    const currentInvoiceTotal = matchingInvoice ? matchingInvoice.total : 0;
    const currentInvoiceRemaining = matchingInvoice ? matchingInvoice.remainingAmount : 0;
    const currentInvoicePaid = matchingInvoice ? matchingInvoice.partialPaid : 0;

    return {
        totalSpent,
        displayDueDate,
        isFullyPaid,
        isOverdue,
        isDueSoon,
        currentInvoice: matchingInvoice, // A fatura objeto completa
        currentInvoiceTotal,
        currentInvoiceRemaining,
        currentInvoicePaid,
        nextActiveInvoice // A próxima fatura real que precisa ser paga (pode ser a mesma da current)
    };
  }, [getInvoices]);

  return { getInvoices, getCardSummary };
}
