import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  Calendar as CalendarIcon,
  Edit,
  Pause,
  Play,
  Trash2,
  Download,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Filter,
  AlertCircle,
  Plus,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import {
  format,
  parseISO,
  isBefore,
  startOfDay,
  addMonths,
  addWeeks,
  addDays,
  addYears,
} from "date-fns";
import { ptBR } from "date-fns/locale";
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
import { ScheduledTransactionForm } from "@/components/ScheduledTransactionForm";
import { EditScheduledTransactionDialog } from "@/components/EditScheduledTransactionDialog";
import { PaymentModal } from "@/components/PaymentModal";
import { exportToCSV, formatCurrencyForCSV } from "@/lib/csvExport";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { useFinancialAction } from "@/hooks/useFinancialAction";

// --- Interfaces ---
interface ScheduledTransaction {
  id: string;
  type: string;
  amount: number;
  description: string | null;
  start_date: string;
  frequency: string;
  occurrences: number | null;
  remaining_occurrences: number | null;
  next_execution_date: string | null;
  is_active: boolean;
  person_id: string | null;
  income_category_id: string | null;
  expense_category_id: string | null;
  expense_type_id: string | null;
  transaction_group_id?: string | null;
  people?: { name: string };
  income_categories?: { name: string };
  expense_categories?: {
    name: string;
    color: string;
    is_credit_card: boolean;
    payment_day?: number;
    closing_days?: number;
    is_archived?: boolean;
  };
  expense_types?: { name: string };
  user_id: string;
  installment_number?: number;
  total_installments?: number;
  created_at: string;
}

type DisplayItem = ScheduledTransaction;

const frequencyLabels: Record<string, string> = {
  once: "Uma vez",
  daily: "Diário",
  weekly: "Semanal",
  monthly: "Mensal",
  yearly: "Anual",
};

export default function ScheduledTransactions() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [newTransactionType, setNewTransactionType] = useState<'income' | 'expense'>('expense');
  const [transactions, setTransactions] = useState<ScheduledTransaction[]>([]);
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") === 'incomes' ? 'incomes' : 'expenses');
  const [loading, setLoading] = useState(true);

  // States de Ação e Filtros
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editTransaction, setEditTransaction] =
    useState<ScheduledTransaction | null>(null);
  const [paymentTransaction, setPaymentTransaction] =
    useState<ScheduledTransaction | null>(null);
  const [confirmCsvOpen, setConfirmCsvOpen] = useState(false);

  const [showFilters, setShowFilters] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [frequencyFilter, setFrequencyFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: string }>({ key: 'created_at', direction: 'descending' });

  // Dados auxiliares
  const [incomeCategories, setIncomeCategories] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [expenseCategories, setExpenseCategories] = useState<
    Array<{
      id: string;
      name: string;
      color: string;
      is_credit_card: boolean;
      payment_day?: number;
      closing_days?: number;
      is_archived?: boolean;
    }>
  >([]);
  const [people, setPeople] = useState<Array<{ id: string; name: string }>>([]);
  const [expenseTypes, setExpenseTypes] = useState<
    Array<{ id: string; name: string; category_id: string }>
  >([]);

  const { 
    isLoading: isActionLoading, 
    hasError: actionHasError, 
    isSuccess: actionSuccess, 
    loadingText, 
    execute: executeAction 
  } = useFinancialAction();

  useEffect(() => {
    if (user) {
      loadTransactions();
      loadAuxiliaryData();
    }
  }, [user, refreshKey]);

  const loadAuxiliaryData = async () => {
    const [inc, exp, pp, et] = await Promise.all([
      supabase.from("income_categories").select("*").eq("user_id", user!.id),
      supabase.from("expense_categories").select("*").eq("user_id", user!.id),
      supabase.from("people").select("*").eq("user_id", user!.id),
      supabase.from("expense_types").select("*").eq("user_id", user!.id),
    ]);
    if (inc.data) setIncomeCategories(inc.data);
    if (exp.data) setExpenseCategories(exp.data);
    if (pp.data) setPeople(pp.data);
    if (et.data) setExpenseTypes(et.data);
  };

  const loadTransactions = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("scheduled_transactions")
      .select(
        `
        *,
        created_at,
        people(name),
        income_categories(name),
        expense_categories(name, color, is_credit_card, payment_day, closing_days, is_archived),
        expense_types(name)
      `
      )
      .eq("user_id", user!.id)

    if (error) {
      toast.error("Erro ao carregar agendamentos");
      console.error(error);
    } else {
      const allTransactions = (data as ScheduledTransaction[]) || [];
      setTransactions(allTransactions);
    }
    setLoading(false);
  };

  const toggleActive = async (id: string, currentStatus: boolean) => {
    const { error } = await supabase
      .from("scheduled_transactions")
      .update({ is_active: !currentStatus })
      .eq("id", id);
    if (error) toast.error("Erro ao atualizar status");
    else {
      toast.success(
        currentStatus ? "Agendamento pausado" : "Agendamento ativado"
      );
      loadTransactions();
    }
  };

  const deleteTransaction = async () => {
    if (!deleteId) return;

    const idToDelete = deleteId;
    setDeleteId(null);

    executeAction({
      loadingText: "EXCLUINDO AGENDAMENTO...",
      action: async () => {
        const { error } = await supabase
          .from("scheduled_transactions")
          .delete()
          .eq("id", idToDelete);
        if (error) throw error;
      },
      onSuccess: () => {
        loadTransactions();
      },
      errorMessage: "Erro ao excluir o registro.",
      successText: "AGENDAMENTO EXCLUÍDO!",
    });
  };

  const handleRefresh = () => setRefreshKey((prev) => prev + 1);
  const openCsvConfirm = () => setConfirmCsvOpen(true);

  // --- Agrupamento e Renderização ---
  const { expenseItems, incomeItems } = useMemo(() => {
    const filtered = transactions.filter(transaction => {
      if (statusFilter !== "all") {
        if (statusFilter === "active" && !transaction.is_active) return;
        if (statusFilter === "paused" && transaction.is_active) return;
      }
      if (frequencyFilter !== "all" && transaction.frequency !== frequencyFilter) return;
      if (categoryFilter !== "all") {
        if (transaction.type === "income" && transaction.income_category_id !== categoryFilter) return;
        if (transaction.type === "expense" && transaction.expense_category_id !== categoryFilter) return;
      }
      // AQUI A MUDANÇA PRINCIPAL: não mostrar despesas de cartão de crédito
      if (transaction.type === 'expense' && transaction.expense_categories?.is_credit_card) {
        return false;
      }
      return true;
    });

    const sortFn = (a: ScheduledTransaction, b: ScheduledTransaction): number => {
      if (!sortConfig) return 0;
      const { key, direction } = sortConfig;

      const getSortableValue = (item: ScheduledTransaction, key: string): any => {
          switch (key) {
              case 'description':
                  return item.description;
              case 'amount':
                  return item.amount;
              case 'category':
                  return item.type === 'income' ? item.income_categories?.name : item.expense_categories?.name;
              case 'frequency':
                  return frequencyLabels[item.frequency];
              case 'next_execution_date':
                  const dateStr = item.next_execution_date;
                  return dateStr ? new Date(dateStr).getTime() : 0;
              case 'created_at':
                  return item.created_at ? new Date(item.created_at).getTime() : 0;
              default:
                  return '';
          }
      };

      const valA = getSortableValue(a, key);
      const valB = getSortableValue(b, key);

      let comparison = 0;
      if (valA > valB) {
          comparison = 1;
      } else if (valA < valB) {
          comparison = -1;
      }

      return direction === 'descending' ? comparison * -1 : comparison;
    };

    const sorted = [...filtered].sort(sortFn);

    return {
      expenseItems: sorted.filter(t => t.type === 'expense'),
      incomeItems: sorted.filter(t => t.type === 'income')
    };
  }, [transactions, statusFilter, frequencyFilter, categoryFilter, sortConfig]);

  const executeExportCSV = () => {
    const rawFiltered = transactions.filter((transaction) => {
      if (activeTab === "expenses" && transaction.type !== "expense") return false;
      if (activeTab === "incomes" && transaction.type !== "income") return false;
      return true;
    });
    const transactionsData = rawFiltered.map((t) => ({
      Tipo: t.type === "income" ? "Entrada" : "Despesa",
      Descrição: t.description || "Sem descrição",
      Valor: formatCurrencyForCSV(Number(t.amount)),
      Pessoa: t.people?.name || "-",
      Categoria:
        t.type === "income"
          ? t.income_categories?.name
          : t.expense_categories?.name,
      "Tipo de Despesa": t.expense_types?.name || "-",
      Frequência: frequencyLabels[t.frequency],
      "Próxima Execução": t.next_execution_date
        ? format(new Date(t.next_execution_date), "dd/MM/yyyy")
        : "-",
      "Ocorrências Restantes":
        t.remaining_occurrences !== null
          ? String(t.remaining_occurrences)
          : "-",
      Status: t.is_active ? "Ativo" : "Pausado",
    }));
    exportToCSV(transactionsData, "transacoes-agendadas", [
      "Tipo",
      "Descrição",
      "Valor",
      "Pessoa",
      "Categoria",
      "Tipo de Despesa",
      "Frequência",
      "Próxima Execução",
      "Ocorrências Restantes",
      "Status",
    ]);
    toast.success("CSV Exportado");
    setConfirmCsvOpen(false);
  };

  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const renderStatusBadge = (transaction: ScheduledTransaction) => {
    if (!transaction.is_active) {
      return <Badge variant="secondary">Pausado</Badge>;
    }

    const today = startOfDay(new Date());
    const nextDate = transaction.next_execution_date ? parseISO(transaction.next_execution_date) : null;
    
    if (nextDate && isBefore(nextDate, today)) {
       if (transaction.type === 'expense') {
           return <Badge variant="destructive">Vencido</Badge>;
       } else {
           return <Badge className="bg-amber-500 hover:bg-amber-600 text-white border-transparent">Recebimento Pendente</Badge>;
       }
    }

    return <Badge variant="default">Agendado</Badge>;
  };

  const renderTransactionsList = (items: DisplayItem[]) => {
    if (loading) {
      return (
        <div className="flex justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      );
    }

    if (items.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center bg-background border rounded-lg">
          <CalendarIcon className="h-10 w-10 text-muted-foreground mb-3" />
          <p className="text-muted-foreground text-sm">
            Nenhum agendamento encontrado
          </p>
        </div>
      );
    }

    const SortableTableHead = ({ children, columnKey }: { children: React.ReactNode, columnKey: string }) => {
      const isSorted = sortConfig.key === columnKey;
      const direction = isSorted ? sortConfig.direction : undefined;

      const handleClick = () => {
          setSortConfig(currentSortConfig => {
              if (currentSortConfig.key === columnKey) {
                  return { key: columnKey, direction: currentSortConfig.direction === 'ascending' ? 'descending' : 'ascending' };
              }
              return { key: columnKey, direction: 'ascending' };
          });
      };

      return (
          <TableHead onClick={handleClick} className="cursor-pointer hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-2">
                  {children}
                  {isSorted && (direction === 'ascending' ? <ArrowUp className="h-3 w-3 text-muted-foreground" /> : <ArrowDown className="h-3 w-3 text-muted-foreground" />)}
              </div>
          </TableHead>
      );
    };

    return (
      <>
        {/* Desktop View */}
        <div className="hidden md:block overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead columnKey="description">Descrição</SortableTableHead>
                <SortableTableHead columnKey="amount">Valor</SortableTableHead>
                <SortableTableHead columnKey="category">Categoria</SortableTableHead>
                <SortableTableHead columnKey="frequency">Frequência</SortableTableHead>
                <SortableTableHead columnKey="next_execution_date">Próxima</SortableTableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const transaction = item as ScheduledTransaction;
                return (
                  <TableRow key={transaction.id}>
                      <TableCell>{transaction.description}</TableCell>
                    <TableCell>
                      R$ {Number(transaction.amount).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      {transaction.type === "income"
                        ? transaction.income_categories?.name
                        : transaction.expense_categories?.name}
                    </TableCell>
                    <TableCell>
                      {frequencyLabels[transaction.frequency]}
                    </TableCell>
                    <TableCell>
                      {transaction.next_execution_date
                        ? format(
                            new Date(transaction.next_execution_date),
                            "dd/MM/yyyy"
                          )
                        : "-"}
                    </TableCell>
                    <TableCell>
                      {renderStatusBadge(transaction)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {transaction.is_active && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() =>
                              setPaymentTransaction({
                                ...transaction,
                                next_execution_date: format(new Date(), "yyyy-MM-dd"),
                              })
                            }
                            className="text-green-600"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() =>
                            setEditTransaction(transaction)
                          }
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() =>
                            toggleActive(
                              transaction.id,
                              transaction.is_active
                            )
                          }
                        >
                          {transaction.is_active ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setDeleteId(transaction.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Mobile View (Responsiva para 320px+) */}
        <div className="md:hidden space-y-3">
          {items.map((item) => {
            const transaction = item as ScheduledTransaction;
            return (
              <div
                key={transaction.id}
                className="rounded-lg border bg-card p-3 shadow-sm text-card-foreground"
              >
                <div className="flex justify-between items-start mb-2 gap-2">
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        variant={
                          transaction.type === "income"
                            ? "default"
                            : "destructive"
                        }
                        className="text-[10px] px-1.5 h-5"
                      >
                        {transaction.type === "income"
                          ? "Entrada"
                          : "Despesa"}
                      </Badge>
                      {renderStatusBadge(transaction)}
                    </div>
                    <h3 className="font-semibold text-sm sm:text-base truncate pr-1">
                      {transaction.description || "Sem descrição"}
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      Data:{" "}
                      {transaction.next_execution_date
                        ? format(
                            new Date(transaction.next_execution_date),
                            "dd/MM/yyyy"
                          )
                        : "-"}
                    </span>
                  </div>
                  <p className="font-bold text-sm sm:text-base whitespace-nowrap">
                    R$ {Number(transaction.amount).toFixed(2)}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs text-muted-foreground mb-3">
                  <div className="flex justify-between items-center border-b border-border/50 pb-1.5 gap-2">
                    <span className="shrink-0">Categoria:</span>
                    <span className="font-medium text-foreground flex items-center gap-1.5 truncate text-right">
                      <span className="truncate block max-w-[140px] sm:max-w-full">
                        {transaction.type === "income"
                          ? transaction.income_categories?.name
                          : transaction.expense_categories?.name}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  {transaction.is_active && (
                    <Button
                      size="sm"
                      variant="default"
                      className="w-full h-8 text-xs bg-green-600 hover:bg-green-700"
                      onClick={() =>
                        setPaymentTransaction({
                          ...transaction,
                          next_execution_date: format(new Date(), "yyyy-MM-dd"),
                        })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                      {transaction.type === "income"
                        ? "Receber"
                        : "Pagar"}
                    </Button>
                  )}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditTransaction(transaction)}
                      className="flex-1 h-8 text-xs px-2 min-w-0"
                    >
                      <Edit className="h-3.5 w-3.5 mr-1.5 shrink-0" />{" "}
                      <span className="truncate">Editar</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        toggleActive(
                          transaction.id,
                          transaction.is_active
                        )
                      }
                      className="flex-1 h-8 text-xs px-2 min-w-0"
                    >
                      {transaction.is_active ? (
                        <>
                          <Pause className="h-3.5 w-3.5 mr-1.5 shrink-0" />{" "}
                          <span className="truncate">Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 mr-1.5 shrink-0" />{" "}
                          <span className="truncate">Ativar</span>
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleteId(transaction.id)}
                      className="flex-none h-8 px-2.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* --- Cabeçalho --- */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold">
            Transações Agendadas
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie suas transações recorrentes
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <Button
            variant={showFilters ? "secondary" : "outline"}
            onClick={() => setShowFilters(!showFilters)}
            className="w-full sm:w-auto"
          >
            <Filter className="h-4 w-4 mr-2" /> Filtros
          </Button>
          <Button
            variant="outline"
            onClick={openCsvConfirm}
            disabled={activeTab === 'expenses' ? expenseItems.length === 0 : incomeItems.length === 0}
            className="w-full sm:w-auto"
          >
            <Download className="h-4 w-4 mr-2" /> Exportar CSV
          </Button>
          <Dialog open={isCreateModalOpen} onOpenChange={setCreateModalOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto">
                <Plus className="mr-2 h-4 w-4" /> Agendar Transação
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100%-2rem)] sm:max-w-[425px] p-6 rounded-lg">
              <DialogHeader>
                <DialogTitle>Agendar Transação</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button
                  variant={newTransactionType === "income" ? "default" : "outline"}
                  onClick={() => setNewTransactionType("income")}
                  className={
                    newTransactionType === "income"
                      ? "bg-green-600 hover:bg-green-700 text-white border-transparent"
                      : "hover:bg-green-50 hover:text-green-600 dark:hover:bg-green-900/20"
                  }
                >
                  <TrendingUp className="mr-2 h-4 w-4" />
                  Entradas
                </Button>
                <Button
                  variant={newTransactionType === "expense" ? "default" : "outline"}
                  onClick={() => setNewTransactionType("expense")}
                  className={
                    newTransactionType === "expense"
                      ? "bg-red-600 hover:bg-red-700 text-white border-transparent"
                      : "hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                  }
                >
                  <TrendingDown className="mr-2 h-4 w-4" />
                  Saídas
                </Button>
              </div>
              <ScheduledTransactionForm
                type={newTransactionType}
                onSuccess={() => {
                  setCreateModalOpen(false);
                  toast.success("Agendamento criado com sucesso!");
                  handleRefresh();
                }}
                onCancel={() => setCreateModalOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* --- Lista Principal --- */}
      <Card id="scheduled-transactions-list" className="border-none shadow-none sm:border sm:shadow-sm bg-transparent sm:bg-card">
        <CardHeader className="px-0 sm:px-6 pt-0 sm:pt-6">
          <CardTitle className="hidden sm:block">Agendamentos</CardTitle>
          <CardDescription className="hidden sm:block">
            Visualize, edite e controle seus agendamentos
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          {showFilters && (
            <div className="flex flex-col gap-3 mb-6 p-4 bg-background border rounded-lg shadow-sm animate-in fade-in slide-in-from-top-2 mx-4 sm:mx-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs font-medium mb-1.5 block">
                    Status
                  </Label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger>
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="active">Ativos</SelectItem>
                      <SelectItem value="paused">Pausados</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          <div className="w-full">
            <div className="grid grid-cols-2 gap-2 mb-4">
              <Button
                variant={activeTab === "expenses" ? "default" : "outline"}
                onClick={() => setActiveTab("expenses")}
                className={
                  activeTab === "expenses"
                    ? "bg-red-600 hover:bg-red-700 text-white border-transparent"
                    : "hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                }
              >
                <TrendingDown className="mr-2 h-4 w-4" />
                Saídas (A Pagar)
              </Button>
              <Button
                variant={activeTab === "incomes" ? "default" : "outline"}
                onClick={() => setActiveTab("incomes")}
                className={
                  activeTab === "incomes"
                    ? "bg-green-600 hover:bg-green-700 text-white border-transparent"
                    : "hover:bg-green-50 hover:text-green-600 dark:hover:bg-green-900/20"
                }
              >
                <TrendingUp className="mr-2 h-4 w-4" />
                Entradas (A Receber)
              </Button>
            </div>

            {activeTab === "expenses" && renderTransactionsList(expenseItems)}
            {activeTab === "incomes" && renderTransactionsList(incomeItems)}
          </div>
        </CardContent>
      </Card>

      {/* Dialogs Padrão */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="w-[calc(100%-20px)] sm:max-w-[425px] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O agendamento será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={deleteTransaction}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmCsvOpen} onOpenChange={setConfirmCsvOpen}>
        <AlertDialogContent className="w-[calc(100%-20px)] sm:max-w-[425px] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Exportar CSV?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={executeExportCSV}>
              Exportar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editTransaction && (
        <EditScheduledTransactionDialog
          transaction={editTransaction}
          onClose={() => setEditTransaction(null)}
          onSuccess={() => {
            setEditTransaction(null);
            handleRefresh();
          }}
        />
      )}
      {paymentTransaction && (
        <PaymentModal
          transaction={paymentTransaction}
          open={!!paymentTransaction}
          onClose={() => setPaymentTransaction(null)}
          onSuccess={() => {
            setPaymentTransaction(null);
            handleRefresh();
          }}
        />
      )}

      <FinancialLoadingOverlay
        isSaving={isActionLoading}
        hasError={actionHasError}
        isSuccess={actionSuccess}
        text={loadingText}
        successText="SUCESSO!"
        errorText="FALHA!"
      />
    </div>
  );
}
