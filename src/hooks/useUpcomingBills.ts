import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { parseISO, differenceInDays, isBefore, startOfDay } from "date-fns";

export interface ScheduledTransaction {
  id: string;
  description: string | null;
  amount: number;
  type: "income" | "expense";
  next_execution_date: string | null;
  frequency: string;
  is_active: boolean;
  remaining_occurrences: number | null;
  person_id: string | null;
  income_category_id: string | null;
  expense_category_id: string | null;
  expense_type_id: string | null;
  transaction_group_id?: string | null;
  installment_number?: number;
  total_installments?: number;
  user_id: string;
  expense_categories?: {
    name: string;
    is_credit_card: boolean;
  };
  income_categories?: {
    name: string;
  };
  expense_types?: {
    name: string;
  };
  people?: {
    name: string;
  };
}

export interface BillGroup {
  id: string;
  isGroup: true;
  categoryName: string;
  categoryId: string;
  next_execution_date: string;
  amount: number;
  items: ScheduledTransaction[];
}

export type DisplayItem = ScheduledTransaction | BillGroup;

export function useUpcomingBills() {
  const { user } = useAuth();
  const [scheduledTransactions, setScheduledTransactions] = useState<ScheduledTransaction[]>([]);
  const [daysAhead, setDaysAhead] = useState<string>("3");
  const [loading, setLoading] = useState(true);
  
  // Filtros
  const [filterType, setFilterType] = useState<"all" | "income" | "expense">("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");

  const loadScheduledTransactions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    
    const { data } = await supabase
      .from("scheduled_transactions")
      .select(`
        *,
        expense_categories(name, is_credit_card),
        expense_types(name),
        income_categories(name),
        people(name)
      `)
      .eq("user_id", user.id)
      .eq("is_active", true)
      .not("next_execution_date", "is", null)
      .order("next_execution_date", { ascending: true });

    if (data) {
      setScheduledTransactions(data as unknown as ScheduledTransaction[]);
    }
    
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadScheduledTransactions();
  }, [loadScheduledTransactions]);

  // Processa e agrupa transações
  const processTransactions = (transactions: ScheduledTransaction[]): DisplayItem[] => {
    const groupedMap: Record<string, BillGroup> = {};
    const singles: ScheduledTransaction[] = [];

    transactions.forEach(t => {
      // Verifica se é despesa de cartão de crédito
      if (t.type === 'expense' && t.expense_categories?.is_credit_card && t.next_execution_date) {
        // Chave única por Categoria (Cartão) + Data de Vencimento
        const key = `${t.expense_category_id}_${t.next_execution_date}`;
        
        if (!groupedMap[key]) {
          groupedMap[key] = {
            id: key,
            isGroup: true,
            categoryName: t.expense_categories.name,
            categoryId: t.expense_category_id!,
            next_execution_date: t.next_execution_date,
            amount: 0,
            items: []
          };
        }
        
        groupedMap[key].items.push(t);
        groupedMap[key].amount += Number(t.amount);
      } else {
        singles.push(t);
      }
    });

    return [...Object.values(groupedMap), ...singles].sort((a, b) => {
      const dateA = new Date(a.next_execution_date || '').getTime();
      const dateB = new Date(b.next_execution_date || '').getTime();
      return dateA - dateB;
    });
  };

  const today = startOfDay(new Date());
  const daysAheadNum = parseInt(daysAhead);
  
  // Extrair categorias para o filtro
  const availableCategories = Array.from(new Set(scheduledTransactions.map(t => {
    if (filterType === 'expense' && t.type !== 'expense') return null;
    if (filterType === 'income' && t.type !== 'income') return null;
    
    return t.type === 'expense' ? t.expense_categories?.name : t.income_categories?.name;
  }).filter(Boolean) as string[])).sort();

  const allItems = processTransactions(scheduledTransactions);

  // Aplicar Filtros
  const filteredItems = allItems.filter(item => {
    // Filtro por Tipo
    if (filterType === 'expense') {
        if (!('isGroup' in item) && item.type !== 'expense') return false;
    }
    if (filterType === 'income') {
        if ('isGroup' in item) return false;
        if (item.type !== 'income') return false;
    }

    // Filtro por Categoria
    if (filterCategory !== 'all') {
        const catName = 'isGroup' in item 
            ? item.categoryName 
            : (item.type === 'expense' ? item.expense_categories?.name : item.income_categories?.name);
        
        if (catName !== filterCategory) return false;
    }

    return true;
  });

  // Separação de Itens
  const expenseItems = filteredItems.filter(item => 'isGroup' in item || item.type === 'expense');
  const incomeItems = filteredItems.filter(item => !('isGroup' in item) && item.type === 'income');

  // 1. Despesas Vencidas
  const overdueExpenses = expenseItems.filter(item => {
    if (!item.next_execution_date) return false;
    const nextDate = startOfDay(parseISO(item.next_execution_date));
    return isBefore(nextDate, today);
  });

  // 2. Despesas a Vencer (no período)
  const upcomingExpenses = expenseItems.filter(item => {
    if (!item.next_execution_date) return false;
    const nextDate = startOfDay(parseISO(item.next_execution_date));
    const daysDiff = differenceInDays(nextDate, today);
    return daysDiff >= 0 && daysDiff <= daysAheadNum;
  });

  // 3. Recebimentos (Vencidos + A Vencer)
  const pendingIncomes = incomeItems.filter(item => {
    if (!item.next_execution_date) return false;
    const nextDate = startOfDay(parseISO(item.next_execution_date));
    // Inclui vencidos e próximos no range
    if (isBefore(nextDate, today)) return true;
    const daysDiff = differenceInDays(nextDate, today);
    return daysDiff >= 0 && daysDiff <= daysAheadNum;
  });

  // 4. Despesas "Escondidas" (apenas contagem simples para sugestão)
  const hiddenExpensesCount = scheduledTransactions.filter(transaction => {
    // Respeitar filtros também na contagem oculta
    if (filterType === 'income') return false;
    if (filterCategory !== 'all') {
        const cat = transaction.expense_categories?.name;
        if (cat !== filterCategory) return false;
    }

    if (transaction.type !== 'expense') return false;
    if (!transaction.next_execution_date) return false;
    const nextDate = startOfDay(parseISO(transaction.next_execution_date));
    const daysDiff = differenceInDays(nextDate, today);
    return daysDiff > daysAheadNum && daysDiff <= 7;
  }).length;

  const totalOverdueExpenses = overdueExpenses.reduce((sum, bill) => sum + Number(bill.amount), 0);
  const totalUpcomingExpenses = upcomingExpenses.reduce((sum, bill) => sum + Number(bill.amount), 0);
  const totalPendingIncomes = pendingIncomes.reduce((sum, bill) => sum + Number(bill.amount), 0);

  return {
    loading,
    daysAhead,
    setDaysAhead,
    filterType,
    setFilterType,
    filterCategory,
    setFilterCategory,
    availableCategories,
    overdueExpenses,
    upcomingExpenses,
    pendingIncomes,
    hiddenExpensesCount,
    totalOverdueExpenses,
    totalUpcomingExpenses,
    totalPendingIncomes,
    refresh: loadScheduledTransactions
  };
}