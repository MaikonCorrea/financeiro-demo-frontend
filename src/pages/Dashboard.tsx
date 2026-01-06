import { useEffect, useState, useMemo, useCallback, UIEvent, useRef } from "react";
import { cn } from "@/lib/utils";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { StatCard } from "@/components/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { BudgetAlert } from "@/components/BudgetAlert";
import { Checkbox } from "@/components/ui/checkbox";
import { UpcomingBillsAlert } from "@/components/UpcomingBillsAlert";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { TablesInsert } from "@/integrations/supabase/types";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  PlusCircle,
  MinusCircle,
  Calculator,
  Info,
  CreditCard,
  Eye,
  EyeOff,
  CalendarDays,
  CheckCircle,
  Check,
  Pause,
  Play,
  Calendar,
  AlertTriangle,
  AlertCircle,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import {
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
  parseISO,
  isBefore,
  startOfDay,
  addMonths,
  addDays,
  setDate,
  subDays,
  isAfter,
  differenceInDays,
  isSameDay,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  TransactionForm,
  TransactionFormData,
} from "@/components/TransactionForm";
import { OnboardingAlert } from "@/components/modals/OnboardingAlert";
import {
  SubscriptionFeedbackModal,
  FeedbackType,
} from "@/components/SubscriptionFeedbackModal";
import { useDate } from "@/contexts/DateContext";
import { CreditCardDialog } from "@/components/CreditCardDialog";
import { InvoicePaymentModal } from "@/components/modals/InvoicePaymentModal";
import { useCreditCardBill, BillItem } from "@/hooks/useCreditCardBill";
import {
  Tooltip as UiTooltip,
  TooltipContent as UiTooltipContent,
  TooltipProvider as UiTooltipProvider,
  TooltipTrigger as UiTooltipTrigger,
} from "@/components/ui/tooltip";

// Interfaces
interface Transaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  date: string;
  person_id: string | null;
  expense_category_id: string | null;
  description?: string | null;
  paid_items_details?: any[];
}

interface ScheduledTransaction extends BillItem {
  id: string;
  start_date: string;
  frequency: string;
  occurrences: number | null;
  remaining_occurrences: number | null;
  person_id: string | null;
  income_category_id: string | null;
  expense_category_id: string | null;
  expense_type_id: string | null;
  transaction_group_id?: string | null;
  installment_number?: number;
  total_installments?: number;
}

interface Person {
  id: string;
  name: string;
}
interface ExpenseCategory {
  id: string;
  name: string;
  color: string;
  is_credit_card?: boolean;
  payment_day?: number;
  closing_days?: number;
  is_archived?: boolean;
}
interface IncomeCategory {
  id: string;
  name: string;
}
interface ExpenseType {
  id: string;
  name: string;
  category_id: string;
}

interface Budget {
  id: string;
  expense_category_id: string;
  limit_amount: number;
  alert_threshold: number;
}

type TransactionInsert = TablesInsert<"transactions">;

const EXPLANATIONS = {
  income: {
    title: "Entradas Realizadas",
    description:
      "Soma de todo o dinheiro que já entrou na sua conta neste mês. Inclui salários recebidos, vendas, reembolsos e o saldo trazido do mês anterior. Não inclui previsões de recebimento futuro.",
  },
  expense: {
    title: "Saídas Realizadas",
    description:
      "Soma de todas as despesas que já foram efetivamente pagas ou debitadas neste mês. Gastos no cartão de crédito só aparecem aqui se você lançar o pagamento da fatura ou a compra individualmente como 'paga'.",
  },
  balance: {
    title: "Saldo Atual (Caixa)",
    description:
      "É o dinheiro que você tem disponível agora, considerando apenas o que já aconteceu. Cálculo: (Total de Entradas Realizadas) - (Total de Saídas Realizadas).",
  },
  projected: {
    title: "Saldo Projetado (Previsão)",
    description:
      "Uma estimativa realista de quanto dinheiro sobrará no final do mês. Pega o seu 'Saldo Atual', soma as entradas previstas e subtrai todas as contas agendadas que ainda precisam ser pagas até o último dia deste mês.",
  },
  final: {
    title: "Resultado Final",
    description:
      "O saldo consolidado deste mês passado. Mostra se você fechou o mês no azul (positivo) ou no vermelho (negativo).",
  },
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate(); // Hook para navegação
  const [searchParams, setSearchParams] = useSearchParams();
  const [waitingForFeedback, setWaitingForFeedback] = useState(
    !!searchParams.get("session_id")
  );
  const [showFeedbackModal, setShowFeedbackModal] = useState<FeedbackType>(null);
  const { selectedMonth, setSelectedMonth, currentMonthDate } = useDate();
  const [availableMonths, setAvailableMonths] = useState<string[]>([
    format(new Date(), "yyyy-MM"),
  ]);

  // Dados
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [scheduledTransactions, setScheduledTransactions] = useState<
    ScheduledTransaction[]
  >([]);
  const [invoicePayments, setInvoicePayments] = useState<Transaction[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>(
    []
  );
  const [incomeCategories, setIncomeCategories] = useState<IncomeCategory[]>(
    []
  );
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);

  // Modais
  const [isPrivacyMode, setIsPrivacyMode] = useState(() => {
    const saved = localStorage.getItem("privacy-mode-enabled");
    // Se não houver configuração salva, inicia ativado por padrão para novos acessos.
    if (saved === null) {
      return false;
    }
    // Caso contrário, usa a preferência salva pelo usuário.
    return JSON.parse(saved);
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [explanationData, setExplanationData] = useState<{
    title: string;
    description: string;
  } | null>(null);

  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
  const [shouldStartTour, setShouldStartTour] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [isAutoPlayPaused, setIsAutoPlayPaused] = useState(false);

  const handleWelcomeModalClose = () => {
    if (dontShowAgain) {
      localStorage.setItem("onboarding-tour-dismissed", "true");
    }
    setIsWelcomeModalOpen(false);
  };

  // Cartões

  const [transactionType, setTransactionType] = useState<"income" | "expense">(
    "expense"
  );
  const [missingCategoryAlert, setMissingCategoryAlert] = useState<
    "income" | "expense" | "credit-card-cat" | "credit-card-type" | null
  >(null);
  const [missingPersonAlert, setMissingPersonAlert] = useState(false);
  const [isCreditCardDialogOpen, setIsCreditCardDialogOpen] = useState(false);

  const isEmptyState =
    !loading && transactions.length === 0 && scheduledTransactions.length === 0;

  const { getCardSummary } = useCreditCardBill(scheduledTransactions, invoicePayments);

  const creditCards = expenseCategories.filter(
    (c) => c.is_credit_card && !c.is_archived
  );

  const loadAvailableMonths = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("transactions")
      .select("date")
      .eq("user_id", user.id)
      .order("date", { ascending: false });

    const uniqueMonths = new Set<string>();
    uniqueMonths.add(format(new Date(), "yyyy-MM"));

    if (data) {
      data.forEach((t) => {
        if (t.date) uniqueMonths.add(t.date.substring(0, 7));
      });
    }
    setAvailableMonths(Array.from(uniqueMonths).sort().reverse());
  };

  // Função inteligente que delega o fechamento mensal para o banco de dados
  const checkAndCarryOverBalance = useCallback(async () => {
    try {
      if (!user) return;

      // Chama a procedure RPC 'process_monthly_closing'
      const { data, error } = await supabase.rpc('process_monthly_closing', {
        p_user_id: user.id
      });

      if (error) {
        console.error("Erro no fechamento automático:", error);
      } else {
        // Log para debug (opcional)
        // console.log("Resultado do fechamento mensal:", data);
        
        // Se houve alteração (criou ou atualizou), recarregamos os dados da tela
        // A resposta do banco geralmente vem como JSON, verifique o tipo se necessário.
        if (data && (data as any).success) {
           // Opcional: Se quiser forçar atualização imediata dos dados após o cálculo:
           // loadData(); 
        }
      }
    } catch (err) {
      console.error("Falha ao tentar processar saldo:", err);
    }
  }, [user]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const startDate = startOfMonth(currentMonthDate);
    const endDate = endOfMonth(startDate);

    await checkAndCarryOverBalance(startDate);

    const [tRes, sRes, pRes, ecRes, icRes, etRes, bRes, ipRes] = await Promise.all([
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user!.id)
        .gte("date", format(startDate, "yyyy-MM-dd"))
        .lte("date", format(endDate, "yyyy-MM-dd")),
      supabase
        .from("scheduled_transactions")
        .select("*")
        .eq("user_id", user!.id),
      supabase.from("people").select("*").eq("user_id", user!.id),
      supabase.from("expense_categories").select("*").eq("user_id", user!.id),
      supabase.from("income_categories").select("*").eq("user_id", user!.id),
      supabase.from("expense_types").select("*").eq("user_id", user!.id),
      supabase
        .from("budgets")
        .select("*")
        .eq("user_id", user!.id)
        .eq("month", startDate.getMonth() + 1)
        .eq("year", startDate.getFullYear()),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user!.id)
        .eq("type", "expense")
        .ilike("description", "%pagamento fatura%"),
    ]);

    if (tRes.data) setTransactions(tRes.data as Transaction[]);
    if (sRes.data)
      setScheduledTransactions(sRes.data as ScheduledTransaction[]);
    if (pRes.data) setPeople(pRes.data);
    if (ecRes.data) setExpenseCategories(ecRes.data);
    if (icRes.data) setIncomeCategories(icRes.data);
    if (etRes.data) setExpenseTypes(etRes.data);
    if (bRes.data) setBudgets(bRes.data);
    if (ipRes.data) setInvoicePayments(ipRes.data as Transaction[]);

    setLoading(false);
  }, [user, selectedMonth, checkAndCarryOverBalance]);

  useEffect(() => {
    if (user) {
      // 1. Executa o fechamento/correção de saldo primeiro
      checkAndCarryOverBalance().then(() => {
        // 2. Após garantir que o saldo está correto, carrega os dados da tela
        loadData();
      });
    }
  }, [user, checkAndCarryOverBalance, loadData]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel(`dashboard-context-listener-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "expense_categories",
          filter: `user_id=eq.${user.id}`,
        },
        loadData
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "expense_types",
          filter: `user_id=eq.${user.id}`,
        },
        loadData
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadData]);

  useEffect(() => {
    // Salva a preferência do modo de privacidade no localStorage sempre que ela mudar.
    localStorage.setItem("privacy-mode-enabled", JSON.stringify(isPrivacyMode));
  }, [isPrivacyMode]);

  useEffect(() => {
    if (user) loadAvailableMonths();
  }, [user]);

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    if (sessionId) {
      setWaitingForFeedback(true);
      if (sessionId === "trial_start") {
        setShowFeedbackModal("trial_start");
      }
    }
  }, [searchParams]);

  useEffect(() => {
    // Escuta o evento disparado pelo Layout quando o modal de assinatura paga é fechado
    const handleFeedbackClosed = () => setWaitingForFeedback(false);
    window.addEventListener(
      "subscription-feedback-closed",
      handleFeedbackClosed
    );
    return () =>
      window.removeEventListener(
        "subscription-feedback-closed",
        handleFeedbackClosed
      );
  }, []);

  useEffect(() => {
    const tourDismissed = localStorage.getItem("onboarding-tour-dismissed");
    if (isEmptyState && !tourDismissed && !waitingForFeedback) {
      const timer = setTimeout(() => {
        setIsWelcomeModalOpen(true);
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [isEmptyState, waitingForFeedback]);

  useEffect(() => {
    if (shouldStartTour) {
      const timer = setTimeout(() => {
        window.dispatchEvent(new CustomEvent("start-onboarding-tour"));
        setShouldStartTour(false); // Reseta o gatilho
      }, 1200); // Atraso de 1.2 seg
      return () => clearTimeout(timer);
    }
  }, [shouldStartTour]);

  // Lógica de Auto-Play do Carrossel (Infinito/Loop)
  useEffect(() => {
    const interval = setInterval(() => {
      // Só executa se a ref existir e estivermos em mobile (tela < 640px)
      // No desktop o layout é vertical, então não devemos rolar.
      if (!isAutoPlayPaused && scrollContainerRef.current && window.innerWidth < 640 && creditCards.length > 1) {
        const container = scrollContainerRef.current;
        const cardWidth = container.children[0].clientWidth;
        const gap = 16; // gap-4 = 1rem = 16px
        const itemWidth = cardWidth + gap;
        
        if (activeCardIndex >= creditCards.length - 1) {
          // Volta para o início (Loop)
          container.scrollTo({ left: 0, behavior: "smooth" });
        } else {
          // Vai para o próximo
          container.scrollTo({ left: (activeCardIndex + 1) * itemWidth, behavior: "smooth" });
        }
      }
    }, 4000); // Troca a cada 4 segundos

    return () => clearInterval(interval);
  }, [creditCards.length, activeCardIndex, isAutoPlayPaused]);

  const handleCardScroll = (event: UIEvent<HTMLDivElement>) => {
    const container = event.currentTarget;
    if (!container || creditCards.length === 0) return;

    // Cada card tem 85vw, o gap é 1rem (16px).
    // A largura total de rolagem por item é sua própria largura mais o gap.
    const cardWidth = container.children[0].clientWidth;
    const gap = 16; // Corresponde a gap-4
    const scrollPerItem = cardWidth + gap;

    // Calcula o índice com base na posição da rolagem
    const newIndex = Math.round(container.scrollLeft / scrollPerItem);

    setActiveCardIndex(Math.min(newIndex, creditCards.length - 1));
  };

  // --- Lógicas de Transação Manual ---
  const handleOpenModal = (type: "income" | "expense" | "credit-card") => {
    if (type === "credit-card") {
      const creditCardCategories = expenseCategories.filter(
        (c) => c.is_credit_card
      );

      if (creditCardCategories.length === 0) {
        setMissingCategoryAlert("credit-card-cat");
        return;
      }

      const creditCardCategoryIds = creditCardCategories.map((c) => c.id);
      const hasCreditCardType = expenseTypes.some((t) =>
        creditCardCategoryIds.includes(t.category_id)
      );

      if (!hasCreditCardType) {
        setMissingCategoryAlert("credit-card-type");
        return;
      }

      setIsCreditCardDialogOpen(true);
      return;
    }

    if (people.length === 0) {
      setMissingPersonAlert(true);
      return;
    }

    if (type === "income" && incomeCategories.length === 0) {
      setMissingCategoryAlert("income");
      setIsModalOpen(false);
      return;
    }

    if (type === "expense") {
      const regularCategories = expenseCategories.filter(
        (c) => !c.is_credit_card
      );
      if (regularCategories.length === 0) {
        console.log("Nenhuma categoria regular encontrada para despesas.");
        setMissingCategoryAlert("expense");
        setIsModalOpen(false);
        return;
      }
    }
    setTransactionType(type as "income" | "expense");
    setIsModalOpen(true);
  };

  const handleSave = async (data: TransactionFormData) => {
    try {
      const transactionData: TransactionInsert = {
        user_id: user!.id,
        type: transactionType,
        amount: parseFloat(data.amount),
        date: data.date,
        description: data.description || null,
        person_id: data.person_id || null,
        income_category_id:
          transactionType === "income" ? data.category_id : null,
        expense_category_id:
          transactionType === "expense" ? data.category_id : null,
        expense_type_id:
          transactionType === "expense" && data.expense_type_id
            ? data.expense_type_id
            : null,
      };
      const { error } = await supabase
        .from("transactions")
        .insert([transactionData]);
      if (error) throw error;
      toast.success("Registrado com sucesso!");
      setIsModalOpen(false);
      loadData();
      loadAvailableMonths();
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar.");
    }
  };

  // --- Cartões e Pagamento em Lote ---

  const [isInvoicePaymentOpen, setIsInvoicePaymentOpen] = useState(false);
  const [invoicePaymentData, setInvoicePaymentData] = useState<any>(null);

  const handleOpenInvoicePayment = (items: ScheduledTransaction[], categoryName: string, nextBill: ScheduledTransaction, totalPaid: number) => {
    const categoryId = nextBill.expense_category_id;
    if (!categoryId || !nextBill.next_execution_date) return;

    const total = items.reduce((sum, item) => sum + item.amount, 0);

    setInvoicePaymentData({
      categoryId,
      categoryName,
      items,
      dueDate: nextBill.next_execution_date,
      amount: total,
      totalPaid,
    });
    setIsInvoicePaymentOpen(true);
  };

  const totalIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const totalExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const balance = totalIncome - totalExpense;
  const isViewingCurrentMonth = selectedMonth === format(new Date(), "yyyy-MM");
  let projectedBalance = balance;
  if (isViewingCurrentMonth) {
    const endOfMonthVal = endOfMonth(new Date());
    const pendingItems = scheduledTransactions.filter(
      (t) =>
        t.is_active &&
        t.next_execution_date &&
        (isBefore(parseISO(t.next_execution_date), endOfMonthVal) ||
          isSameDay(parseISO(t.next_execution_date), endOfMonthVal))
    );

    const pendingExpenses = pendingItems
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const pendingIncomes = pendingItems
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    projectedBalance = balance - pendingExpenses + pendingIncomes;
  }
  const expensesByCategory = expenseCategories
    .map((c) => ({
      name: c.name,
      value: transactions
        .filter((t) => t.type === "expense" && t.expense_category_id === c.id)
        .reduce((sum, t) => sum + Number(t.amount), 0),
      color: c.color,
    }))
    .filter((i) => i.value > 0)
    .sort((a, b) => b.value - a.value);
  const incomeByPerson = people
    .map((p) => ({
      name: p.name,
      value: transactions
        .filter((t) => t.type === "income" && t.person_id === p.id)
        .reduce((sum, t) => sum + Number(t.amount), 0),
    }))
    .filter((i) => i.value > 0);
  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);

  const formatValue = (val: number) => {
    if (isPrivacyMode) {
      return "R$ ••••,••";
    }
    return formatCurrency(val);
  };

  const totalExpensesForChart = useMemo(() => expensesByCategory.reduce((acc, curr) => acc + curr.value, 0), [expensesByCategory]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="rounded-lg border bg-background p-2 shadow-sm">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col">
              <span className="text-[0.7rem] uppercase text-muted-foreground">
                Categoria
              </span>
              <span className="font-bold text-foreground">{data.name}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[0.7rem] uppercase text-muted-foreground">
                Valor
              </span>
              <span className="font-bold text-foreground">
                {formatValue(data.value)}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };


  if (loading)
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );

  return (
    <>
      <div className="space-y-6 md:space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                Dashboard
              </h1>
              <p className="text-sm md:text-base text-muted-foreground">
                Visão geral das suas finanças
              </p>
            </div>
            <Button
              size="icon"
              variant="link"
              className="md:hidden text-muted-foreground hover:text-muted-foreground transition-transform hover:scale-110 hover:no-underline"
              onClick={() => setIsPrivacyMode(!isPrivacyMode)}
              title={
                isPrivacyMode
                  ? "Mostrar valores"
                  : "Ocultar valores (Modo Foco)"
              }
            >
              {isPrivacyMode ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto items-center">
            <Button
              size="icon"
              variant="link"
              className="hidden md:inline-flex text-muted-foreground hover:text-muted-foreground transition-transform hover:scale-110 hover:no-underline"
              onClick={() => setIsPrivacyMode(!isPrivacyMode)}
              title={
                isPrivacyMode
                  ? "Mostrar valores"
                  : "Ocultar valores (Modo Foco)"
              }
            >
              {isPrivacyMode ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
            <div className="flex gap-2 w-full sm:w-auto">
              <Button
                onClick={() => handleOpenModal("income")}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold"
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Entrada
              </Button>
              <Button
                onClick={() => handleOpenModal("expense")}
                variant="destructive"
                className="flex-1 font-bold"
              >
                <MinusCircle className="mr-2 h-4 w-4" /> Saída
              </Button>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <Button
                onClick={() => handleOpenModal("credit-card")}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-sm"
              >
                <CreditCard className="mr-2 h-4 w-4" /> Cartão de Crédito
              </Button>
            </div>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-[160px] order-first sm:order-none font-medium self-end sm:self-auto">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent>
                {availableMonths.map((monthStr) => {
                  const [year, month] = monthStr.split("-");
                  const date = new Date(parseInt(year), parseInt(month) - 1);
                  const formattedDate = format(date, "MMM 'de' yyyy", { locale: ptBR });
                  return (
                    <SelectItem key={monthStr} value={monthStr}>
                      {formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1)}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isEmptyState ? (
          <div className="flex flex-col items-center justify-center py-12 space-y-6 text-center border-2 border-dashed rounded-xl bg-muted/10 animate-in fade-in zoom-in duration-500">
            <div className="space-y-2">
              <h3 className="text-2xl font-bold">
                Comece a controlar suas finanças
              </h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                Seu dashboard está vazio. Adicione sua primeira receita ou
                despesa para ver os gráficos e estatísticas.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button
                size="lg"
                onClick={() => handleOpenModal("income")}
                className="bg-green-600 hover:bg-green-700 text-white font-bold text-lg h-14 px-8 shadow-lg hover:shadow-xl transition-all hover:-translate-y-1"
              >
                <PlusCircle className="mr-2 h-6 w-6" />
                Adicionar primeira Entrada
              </Button>
              <Button
                size="lg"
                onClick={() => handleOpenModal("expense")}
                variant="destructive"
                className="font-bold text-lg h-14 px-8 shadow-lg hover:shadow-xl transition-all hover:-translate-y-1"
              >
                <MinusCircle className="mr-2 h-6 w-6" />
                Adicionar primeira Despesa
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Cards Principais */}
            <div className="grid grid-cols-2 gap-3 md:gap-4 md:grid-cols-4">
              <div
                onClick={() => navigate("/income")}
                className="cursor-pointer hover:scale-[1.02] transition-transform"
              >
                <StatCard
                  title="Entradas"
                  value={formatValue(totalIncome)}
                  icon={TrendingUp}
                  variant="success"
                />
              </div>
              <div
                onClick={() => navigate("/expenses")}
                className="cursor-pointer hover:scale-[1.02] transition-transform"
              >
                <StatCard
                  title="Saídas"
                  value={formatValue(totalExpense)}
                  icon={TrendingDown}
                  variant="destructive"
                />
              </div>
              <div
                onClick={() => setExplanationData(EXPLANATIONS["balance"])}
                className="cursor-pointer hover:scale-[1.02] transition-transform"
              >
                <StatCard
                  title="Saldo do Mês"
                  value={formatValue(balance)}
                  icon={Wallet}
                  variant={balance >= 0 ? "success" : "destructive"}
                />
              </div>
              {isViewingCurrentMonth ? (
                <div
                  onClick={() => setExplanationData(EXPLANATIONS["projected"])}
                  className="cursor-pointer hover:scale-[1.02] transition-transform"
                >
                  <StatCard
                    title="Saldo Projetado"
                    value={formatValue(projectedBalance)}
                    icon={Calculator}
                    variant={projectedBalance >= 0 ? "default" : "destructive"}
                    className={
                      projectedBalance < 0
                        ? "bg-red-50 dark:bg-red-950/20 border-red-200"
                        : "bg-blue-50 dark:bg-blue-950/20 border-blue-200"
                    }
                  />
                </div>
              ) : (
                <div
                  onClick={() => setExplanationData(EXPLANATIONS["final"])}
                  className="cursor-pointer hover:scale-[1.02] transition-transform"
                >
                  <StatCard
                    title="Resultado Final"
                    value={formatValue(balance)}
                    icon={Wallet}
                    variant="default"
                    className="opacity-50"
                  />
                </div>
              )}
            </div>

            {/* SEÇÃO: Meus Cartões */}
            {creditCards.length > 0 && (
              <Card>
                <CardHeader className="pb-3 px-4 sm:px-6 flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-primary" /> Meus Cartões
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 sm:hidden text-muted-foreground"
                    onClick={() => setIsAutoPlayPaused(!isAutoPlayPaused)}
                  >
                    {isAutoPlayPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </Button>
                </CardHeader>
                <CardContent className="p-0 sm:p-6 sm:pt-0">
                  <div
                    ref={scrollContainerRef}
                    onScroll={handleCardScroll}
                    className="flex sm:flex-col gap-4 overflow-x-auto pb-4 sm:pb-0 px-4 sm:px-0 scroll-px-4 snap-x snap-mandatory sm:snap-none scrollbar-hide"
                  >
                  {creditCards.map((card) => {
                    const cardSummary = getCardSummary(card);
                    // Não renderiza o cartão se não houver gastos e nenhuma fatura (nem futura)
                    if (!cardSummary.nextActiveInvoice && cardSummary.totalSpent === 0) return null;

                    const {
                      totalSpent,
                      displayDueDate,
                      isFullyPaid,
                      isOverdue,
                      isDueSoon,
                      currentInvoiceTotal,
                      currentInvoiceRemaining,
                      currentInvoicePaid,
                      nextActiveInvoice,
                    } = cardSummary;

                    const cardBudget = budgets.find(
                      (b) => b.expense_category_id === card.id
                    );

                    const limit = cardBudget ? cardBudget.limit_amount : 0;
                    const available = limit - totalSpent;

                    return (
                      <div
                        key={card.id}
                        onClick={() =>
                          navigate(`/cartoes-de-credito?cardId=${card.id}`)
                        }
                        className="min-w-[85vw] sm:min-w-0 snap-start flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 border rounded-lg gap-4 cursor-pointer transition-all hover:brightness-95 dark:hover:brightness-110"
                        style={{
                          backgroundColor: `${card.color}1A`,
                          borderColor: `${card.color}33`,
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <div
                                               style={{ backgroundColor: card.color }}
                          />
                          <div>
                            <h3 className="font-semibold text-base">
                              {card.name}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                              Total Utilizado:{" "}
                              <span className="font-medium text-foreground">
                                {formatValue(totalSpent)}
                              </span>
                            </p>
                            {currentInvoicePaid > 0 && (
                              <p className="text-xs text-green-600 flex items-center gap-1 mt-0.5">
                                <CheckCircle className="h-3 w-3" />
                                Pago na fatura: {formatValue(currentInvoicePaid)}
                              </p>
                            )}
                            {cardBudget && limit > 0 && (
                              <div className="mt-1.5 space-y-1">
                                <p className="text-xs text-muted-foreground">
                                  Disponível:{" "}
                                  <span
                                    className={cn(
                                      "font-medium",
                                      available < 0
                                        ? "text-destructive"
                                        : "text-green-600"
                                    )}
                                  >
                                    {formatValue(available)}
                                  </span>
                                </p>
                                <div className="h-1.5 w-full rounded-full bg-primary/10 overflow-hidden">
                                  <div
                                    className="h-1.5 rounded-full transition-all"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        (totalSpent / limit) * 100
                                      )}%`,
                                      backgroundColor:
                                        totalSpent / limit > 1
                                          ? "hsl(var(--destructive))"
                                          : totalSpent / limit > 0.9
                                          ? "#f59e0b"
                                          : card.color,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-1 w-full sm:w-auto justify-between sm:justify-end items-center gap-4">
                          <div className="text-right">
                            <span className="text-xs text-muted-foreground block capitalize">
                              Fatura Atual
                            </span>
                            <div className="flex flex-col items-end">
                              <div className="flex items-center gap-1.5">
                                {isFullyPaid ? (
                                  <CheckCircle className="h-3.5 w-3.5 text-green-500" />
                                ) : isOverdue ? (
                                  <UiTooltipProvider>
                                    <UiTooltip>
                                      <UiTooltipTrigger asChild>
                                        <div className="cursor-pointer"><AlertCircle className="h-4 w-4 text-destructive animate-pulse" /></div>
                                      </UiTooltipTrigger>
                                      <UiTooltipContent>
                                        <p>Fatura Vencida!</p>
                                      </UiTooltipContent>
                                    </UiTooltip>
                                    
                                  </UiTooltipProvider>
                                ) : isDueSoon ? (
                                  <UiTooltipProvider>
                                    <UiTooltip>
                                      <UiTooltipTrigger asChild>
                                        <div className="cursor-pointer"><AlertTriangle className="h-4 w-4 text-yellow-500 animate-pulse" /></div>
                                      </UiTooltipTrigger>
                                      <UiTooltipContent>
                                        <p>Vence em breve!</p>
                                      </UiTooltipContent>
                                    </UiTooltip>
                                    <p>Vence em breve!</p>
                                  </UiTooltipProvider>
                                ) : (
                                  <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                                <span className="text-sm font-medium">
                                  {format(displayDueDate, "dd/MM")}
                                </span>
                              </div>
                              <span className={cn(
                                "text-base font-bold",
                                isFullyPaid ? "text-green-600" : "text-foreground"
                              )}>
                                {formatValue(currentInvoiceTotal)}
                              </span>
                              {!isFullyPaid && currentInvoicePaid > 0 && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  Restante: <span className="text-red-600 font-bold">{formatValue(currentInvoiceRemaining)}</span>
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {nextActiveInvoice && (
                              <Button
                                size="sm"
                                variant="outline"
                                className={cn("h-7 text-xs", isFullyPaid && "border-green-200 bg-green-50 text-green-700 hover:bg-green-100 dark:border-green-800 dark:bg-green-950/30 dark:text-green-400 dark:hover:bg-green-900/50")}
                                disabled={isFullyPaid}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const items = nextActiveInvoice.items as ScheduledTransaction[];
                                  handleOpenInvoicePayment(
                                    items,
                                    card.name,
                                    items[0], // Passa o primeiro item como referência da fatura
                                    nextActiveInvoice.partialPaid
                                  );
                                }}
                              >
                                {isFullyPaid ? (
                                  <Check className="h-4 w-4 sm:mr-1.5" />
                                ) : (
                                  <CheckCircle className="h-4 w-4 sm:mr-1.5" />
                                )}{" "}
                                <span className="hidden sm:inline">{isFullyPaid ? "Pago" : "Pagar"}</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {/* Spacer para permitir que o último card alinhe ao início (snap-start) */}
                  <div className="min-w-[20vw] shrink-0 sm:hidden" />
                  </div>
                  {/* Indicador de Progresso (Pontinhos) */}
                  <div className="flex justify-center gap-2 mt-4 sm:hidden">
                    {creditCards.map((_, index) => (
                      <div
                        key={index}
                        className={cn(
                          "h-2 w-2 rounded-full bg-primary/20 transition-all duration-300",
                          activeCardIndex === index && "w-5 bg-primary"
                        )}
                      />
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Alertas e Gráficos */}
            <UpcomingBillsAlert
              onTransactionUpdate={loadData}
              isPrivacyMode={isPrivacyMode}
            />

            {budgets.map((budget) => {
              const cat = expenseCategories.find(
                (c) => c.id === budget.expense_category_id
              );
              if (!cat) return null;
              const spent = transactions
                .filter(
                  (t) => t.expense_category_id === budget.expense_category_id
                )
                .reduce((sum, t) => sum + parseFloat(t.amount.toString()), 0);
              return (
                <BudgetAlert
                  key={budget.id}
                  categoryName={cat.name}
                  spent={spent}
                  limit={budget.limit_amount}
                  color={cat.color}
                  threshold={budget.alert_threshold}
                  isPrivacyMode={isPrivacyMode}
                />
              );
            })}

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    Despesas por Categoria
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {expensesByCategory.length > 0 ? (
                    <div className="flex flex-col lg:flex-row items-center gap-8">
                      <div className="h-[250px] w-full lg:w-1/2">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={expensesByCategory}
                              cx="50%"
                              cy="50%"
                              labelLine={false}
                              label={false}
                              outerRadius={110}
                              innerRadius={80}
                              paddingAngle={2}
                              dataKey="value"
                              stroke="hsl(var(--background))"
                              strokeWidth={2}
                            >
                              {expensesByCategory.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} content={<CustomTooltip />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="w-full lg:w-1/2 max-h-[250px] overflow-y-auto pr-2 space-y-3">
                        {expensesByCategory.map((entry) => {
                          const percentage = totalExpensesForChart > 0 ? (entry.value / totalExpensesForChart) * 100 : 0;
                          return (
                            <div key={entry.name} className="flex items-center gap-4 text-sm">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                                <span className="font-medium truncate">{entry.name}</span>
                              </div>
                              <div className="w-24 text-right">
                                <span className="font-bold">{formatValue(entry.value)}</span>
                              </div>
                              <div className="w-12 text-right text-muted-foreground">
                                {percentage.toFixed(0)}%
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-[300px] items-center justify-center">
                      {totalIncome > 0 ? (
                        <Button
                          onClick={() => handleOpenModal("expense")}
                          variant="destructive"
                          className="gap-2"
                        >
                          <MinusCircle className="h-4 w-4" />
                          Adicionar primeira Despesa
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">
                          Nenhuma despesa registrada
                        </span>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Entradas por Pessoa</CardTitle>
                </CardHeader>
                <CardContent>
                  {incomeByPerson.length > 0 ? (
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={incomeByPerson}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" fontSize={12} />
                          <YAxis fontSize={12} />
                          <Tooltip
                            formatter={(value: number) => formatValue(value)}
                          />
                          <Bar dataKey="value" fill="hsl(var(--success))" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="flex h-[300px] items-center justify-center">
                      {totalExpense > 0 ? (
                        <Button
                          onClick={() => handleOpenModal("income")}
                          className="bg-green-600 hover:bg-green-700 text-white gap-2"
                        >
                          <PlusCircle className="h-4 w-4" />
                          Adicionar primeira Entrada
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">
                          Nenhuma entrada registrada
                        </span>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* --- MODAIS --- */}
        <Dialog
          open={isWelcomeModalOpen}
          onOpenChange={(open) => !open && handleWelcomeModalClose()}
        >
          <DialogContent className="w-[calc(100%-20px)] sm:max-w-md rounded-lg">
            <DialogHeader>
              <DialogTitle>Tour Rápido</DialogTitle>
              <DialogDescription>
                Preparamos um tour rápido para mostrar as principais
                funcionalidades do sistema.
              </DialogDescription>
            </DialogHeader>

            <div className="py-2 text-sm text-muted-foreground">
              <p>
                Clique no botão abaixo para começar, ou feche esta janela para
                explorar por conta própria.
              </p>

              <div className="flex items-center space-x-2 mt-4 pt-4 border-t">
                <Checkbox
                  id="dont-show-again"
                  checked={dontShowAgain}
                  onCheckedChange={(checked) =>
                    setDontShowAgain(checked as boolean)
                  }
                />
                <label
                  htmlFor="dont-show-again"
                  className="text-sm font-medium leading-none text-muted-foreground cursor-pointer"
                >
                  Não mostrar novamente
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={handleWelcomeModalClose}>
                Fechar
              </Button>
              <Button
                className="bg-green-600 hover:bg-green-700 text-white"
                onClick={() => {
                  setShouldStartTour(true);
                  handleWelcomeModalClose();
                }}
              >
                Iniciar Tour
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
          <DialogContent className="w-[calc(100%-20px)] sm:max-w-[425px] rounded-lg">
            <DialogHeader>
              <DialogTitle>
                {transactionType === "income" ? "Nova Entrada" : "Nova Saída"}
              </DialogTitle>
              <DialogDescription className="hidden">
                Lançamento rápido
              </DialogDescription>
            </DialogHeader>

            <TransactionForm
              type={transactionType}
              people={people}
              categories={
                transactionType === "income"
                  ? incomeCategories
                  : expenseCategories.filter((c) => !c.is_credit_card)
              }
              expenseTypes={expenseTypes}
              onSave={handleSave}
              onCancel={() => setIsModalOpen(false)}
            />
          </DialogContent>
        </Dialog>

        <InvoicePaymentModal
          isOpen={isInvoicePaymentOpen}
          onOpenChange={setIsInvoicePaymentOpen}
          invoiceData={invoicePaymentData}
          onSuccess={() => {
            loadData();
            loadAvailableMonths();
          }}
        />

        <Dialog
          open={!!explanationData}
          onOpenChange={(open) => !open && setExplanationData(null)}
        >
          <DialogContent className="w-[calc(100%-20px)] sm:max-w-md rounded-lg">
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-primary" />
                <DialogTitle>{explanationData?.title}</DialogTitle>
              </div>
              <DialogDescription className="text-base text-foreground leading-relaxed pt-2">
                {explanationData?.description}
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end pt-2">
              <Button onClick={() => setExplanationData(null)}>Entendi</Button>
            </div>
          </DialogContent>
        </Dialog>

        <OnboardingAlert
          isOpen={!!missingCategoryAlert}
          onOpenChange={(open) => {
            if (!open) {
              setMissingCategoryAlert(null);
            }
          }}
          title={
            missingCategoryAlert === "income"
              ? "Cadastre uma Categoria de Receita"
              : missingCategoryAlert === "expense"
              ? "Cadastre uma Categoria de Despesa"
              : missingCategoryAlert === "credit-card-cat"
              ? "Configure seu Cartão de Crédito"
              : "Cadastre um Tipo de Despesa para o Cartão"
          }
          actionText={
            missingCategoryAlert === "credit-card-cat"
              ? "Configurar Agora"
              : "Ir para Configurações"
          }
          onAction={() => {
            if (missingCategoryAlert === "credit-card-cat") {
              setMissingCategoryAlert(null);
              navigate("/cartoes-de-credito?tab=cards&add=true");
            } else {
              const targetTab =
                missingCategoryAlert === "expense"
                  ? "expense-categories"
                  : missingCategoryAlert === "income"
                  ? "income"
                  : "expense-types";

              setMissingCategoryAlert(null);
              navigate(`/settings?tab=${targetTab}`);
            }
          }}
        >
          {missingCategoryAlert === "income" && (
            <>
              <p>
                Para registrar uma entrada, você precisa de pelo menos uma
                categoria de receita.
              </p>
              <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md">
                <li>
                  Vá para{" "}
                  <Link
                    to="/settings?tab=income"
                    onClick={() => setMissingCategoryAlert(null)}
                    className="font-bold text-primary hover:underline"
                  >
                    Configurações
                  </Link>
                  .
                </li>
                <li>
                  Cadastre uma nova <strong>Categoria de Receita</strong> (ex:
                  Salário, Vendas).
                </li>
              </ol>
            </>
          )}
          {missingCategoryAlert === "expense" && (
            <>
              <p>
                Para registrar uma saída comum (dinheiro/débito), é necessário
                uma categoria que <strong>não seja</strong> cartão de crédito.
              </p>
              <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md">
                <li>
                  Vá para{" "}
                  <Link
                    to="/settings?tab=expense-categories"
                    onClick={() => setMissingCategoryAlert(null)}
                    className="font-bold text-primary hover:underline"
                  >
                    Configurações
                  </Link>
                  .
                </li>
                <li>
                  Cadastre uma nova <strong>Categoria de Despesa</strong> (ex:
                  Moradia, Lazer).
                </li>
                <li>
                  Certifique-se de que a opção "É Cartão de Crédito?"{" "}
                  <strong>esteja desmarcada</strong>.
                </li>
              </ol>
            </>
          )}
          {missingCategoryAlert === "credit-card-cat" && (
            <div className="space-y-4">
              <p>Para registrar gastos no cartão, é necessário configurar uma categoria específica.</p>
              <p className="text-sm text-muted-foreground mt-2">Clique no botão abaixo para ir para a tela de configuração e adicionar seu primeiro cartão.</p>
            </div>
          )}
          {missingCategoryAlert === "credit-card-type" && (
            <>
              <p>
                Você já tem um cartão configurado, mas precisa criar pelo menos
                um <strong>Tipo de Despesa</strong> para ele.
              </p>
              <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md mt-3">
                <li>
                  Vá para{" "}
                  <Link
                    to="/settings?tab=expense-types"
                    onClick={() => setMissingCategoryAlert(null)}
                    className="font-bold text-primary hover:underline"
                  >
                    Configurações
                  </Link>
                  .
                </li>
                <li>
                  Clique em "Adicionar" na aba <strong>Tipos de Despesa</strong>
                  .
                </li>
                <li>
                  Selecione a categoria do seu cartão e dê um nome (ex: "Compras
                  Gerais").
                </li>
              </ol>
            </>
          )}
        </OnboardingAlert>

        <OnboardingAlert
          isOpen={missingPersonAlert}
          onOpenChange={() => setMissingPersonAlert(false)}
          title="Cadastre uma Pessoa ou Conta"
          actionText="Ir para Configurações"
          onAction={() => {
            setMissingPersonAlert(false);
            navigate("/settings?tab=people");
          }}
        >
          <p>
            Para organizar seus lançamentos, cadastre quem realizou a
            movimentação (você, cônjuge, empresa, etc).
          </p>
          <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md">
            <li>
              Vá para{" "}
              <Link
                to="/settings?tab=people"
                onClick={() => setMissingPersonAlert(false)}
                className="font-bold text-primary hover:underline"
              >
                Configurações
              </Link>
              .
            </li>
            <li>
              Cadastre uma nova <strong>Pessoa</strong>.
            </li>
          </ol>
        </OnboardingAlert>

        <SubscriptionFeedbackModal
          isOpen={!!showFeedbackModal}
          type={showFeedbackModal}
          onClose={() => {
            setShowFeedbackModal(null);
            setWaitingForFeedback(false);
            setSearchParams((params) => {
              params.delete("session_id");
              params.delete("type");
              return params;
            });
          }}
        />
      </div>

      <CreditCardDialog
        open={isCreditCardDialogOpen}
        onOpenChange={setIsCreditCardDialogOpen}
        onSuccess={loadData}
      />
    </>
  );
}
