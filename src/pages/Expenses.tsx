import { useEffect, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom"; // Hook para navegação
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { BudgetAlert } from "@/components/BudgetAlert";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Download,
  TrendingUp,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  ChevronUp,
  Filter,
  Layers,
  CreditCard,
  AlertCircle,
  Receipt,
  CalendarClock,
} from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfYear,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { exportToCSV, formatCurrencyForCSV } from "@/lib/csvExport";
import { DateRange } from "react-day-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { TransactionForm, TransactionFormData } from "@/components/TransactionForm";
import { OnboardingAlert } from "@/components/modals/OnboardingAlert";
import { ConfirmationDialog } from "@/components/modals/ConfirmationDialog";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { useTransactionDeletion } from "@/hooks/useTransactionDeletion";
import { useDate } from "@/contexts/DateContext";

interface Transaction {
  id: string;
  amount: number;
  date: string;
  description: string | null;
  person_id: string | null;
  expense_category_id: string | null;
  expense_type_id: string | null;
  interest_amount?: number;
  transaction_group_id?: string | null;
  people?: { name: string };
  expense_categories?: { name: string; color: string };
  expense_types?: { name: string };
  installment_number?: number;
  total_installments?: number;
  paid_items_details?: Record<string, unknown>[] | null;
  linked_scheduled_transaction_id?: string | null;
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

export default function Expenses() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [showCategoryTotals, setShowCategoryTotals] = useState(false);

  const [showInterestOnly, setShowInterestOnly] = useState(false);

  const [missingCategoryAlert, setMissingCategoryAlert] = useState(false);
  const [confirmCsvOpen, setConfirmCsvOpen] = useState(false);
  const [missingPersonAlert, setMissingPersonAlert] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const ITEMS_PER_PAGE = 5;
  const { dateRange, setDateRange, setPresetRange } = useDate();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);

  // Resetar página quando filtros mudam
  useEffect(() => {
      setCurrentPage(1);
  }, [dateRange, categoryFilter, typeFilter, personFilter, showInterestOnly]);

  const loadData = async () => {
    if (!dateRange?.from) return;
    setLoading(true);
    try {
      const startDate = dateRange.from;
      const endDate = dateRange.to || dateRange.from;
      const from = (currentPage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      let query = supabase
        .from("transactions")
        .select(
          "*, people(name), expense_categories(name, color), expense_types(name)",
          { count: 'exact' }
        )
        .eq("user_id", user!.id)
        .eq("type", "expense")
        .gte("date", format(startDate, "yyyy-MM-dd"))
        .lte("date", format(endDate, "yyyy-MM-dd"));

      if (categoryFilter !== "all") query = query.eq("expense_category_id", categoryFilter);
      if (typeFilter !== "all") query = query.eq("expense_type_id", typeFilter);
      if (personFilter !== "all") query = query.eq("person_id", personFilter);
      if (showInterestOnly) query = query.gt("interest_amount", 0);

      query = query.order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, to);

      const [tRes, pRes, cRes, etRes, bRes] = await Promise.all([
        query,
        supabase.from("people").select("*").eq("user_id", user!.id),
        supabase.from("expense_categories").select("*").eq("user_id", user!.id),
        supabase.from("expense_types").select("*").eq("user_id", user!.id),
        supabase
          .from("budgets")
          .select("*")
          .eq("user_id", user!.id)
          .eq("month", startDate.getMonth() + 1)
          .eq("year", startDate.getFullYear()),
      ]);

      if (tRes.error) throw tRes.error;
      if (pRes.error) throw pRes.error;
      if (cRes.error) throw cRes.error;
      if (etRes.error) throw etRes.error;
      if (bRes.error) throw bRes.error;

      if (tRes.data) setTransactions(tRes.data);
      if (tRes.count !== null) setTotalCount(tRes.count);
      if (pRes.data) setPeople(pRes.data);
      if (cRes.data) setCategories(cRes.data);
      if (etRes.data) setExpenseTypes(etRes.data);
      if (bRes.data) setBudgets(bRes.data);
    } catch (error) {
      console.error("Erro ao carregar dados:", error);
      toast.error("Erro ao carregar dados. Verifique sua conexão.");
    } finally {
      setLoading(false);
      setIsInitialLoad(false);
    }
  };

  const {
    transactionToDelete,
    setTransactionToDelete,
    deleteMode,
    setDeleteMode,
    restoreSchedule,
    setRestoreSchedule,
    handleDeleteClick,
    onDeleteConfirm,
    isActionLoading,
    hasError,
    isSuccess,
    loadingText, 
    successText, 
    errorText
  } = useTransactionDeletion(loadData);

  useEffect(() => {
    if (user && dateRange?.from) loadData();
  }, [user, dateRange, currentPage, categoryFilter, typeFilter, personFilter, showInterestOnly]);
  useEffect(() => {
    if (!isPopoverOpen) setShowCalendar(false);
  }, [isPopoverOpen]);

  useEffect(() => {
    if (categoryFilter === "all") setTypeFilter("all");
  }, [categoryFilter]);

  const initialDataForForm = useMemo(() => {
    if (!editingId) return undefined;
    const transactionToEdit = transactions.find((t) => t.id === editingId);
    if (!transactionToEdit) return undefined;

    return {
      amount: transactionToEdit.amount.toString(),
      date: transactionToEdit.date,
      description: transactionToEdit.description || "",
      person_id: transactionToEdit.person_id || "",
      category_id: transactionToEdit.expense_category_id || "",
      expense_type_id: transactionToEdit.expense_type_id || "",
    };
  }, [editingId, transactions]);

  const handleSave = async (data: TransactionFormData) => {
    const payload = {
      user_id: user!.id,
      type: "expense" as const,
      amount: parseFloat(data.amount),
      date: data.date,
      description: data.description || null,
      person_id: data.person_id || null,
      expense_category_id: data.category_id,
      expense_type_id: data.expense_type_id,
      income_category_id: null,
    };
    if (editingId) {
      await supabase.from("transactions").update(payload).eq("id", editingId);
      toast.success("Atualizado!");
    } else {
      await supabase.from("transactions").insert([payload]);
      toast.success("Adicionado!");
    }
    setDialogOpen(false);
    setEditingId(null);
    loadData();
  };

  const handleEdit = (t: Transaction) => {
    setEditingId(t.id);
    setDialogOpen(true);
  };

  const handleNewExpenseClick = () => {
    const regularCategories = categories.filter((c) => !c.is_credit_card);
    if (regularCategories.length === 0) {
      setDialogOpen(false);
      setMissingCategoryAlert(true);
      return;
    }
    else if (people.length === 0) {
      setDialogOpen(false);
      setMissingPersonAlert(true);
      return;
    }
    setEditingId(null);
    setDialogOpen(true);
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);

  const filteredTransactions = transactions;

  const totalInterest = filteredTransactions.reduce(
    (acc, t) => acc + (Number(t.interest_amount) || 0),
    0
  );
  const totalByCategory = filteredTransactions.reduce((acc, t) => {
    const name = t.expense_categories?.name;
    if (name) {
      if (!acc[name]) acc[name] = 0;
      acc[name] += Number(t.amount);
    }
    return acc;
  }, {} as Record<string, number>);

  const openCsvConfirm = () => setConfirmCsvOpen(true);
  const executeExportCSV = async () => {
    toast.loading("Gerando CSV...");
    const startDate = dateRange?.from;
    const endDate = dateRange?.to || dateRange?.from;
    
    let query = supabase
      .from("transactions")
      .select("*, people(name), expense_categories(name, color), expense_types(name)")
      .eq("user_id", user!.id)
      .eq("type", "expense")
      .gte("date", format(startDate!, "yyyy-MM-dd"))
      .lte("date", format(endDate!, "yyyy-MM-dd"));

    if (categoryFilter !== "all") query = query.eq("expense_category_id", categoryFilter);
    if (typeFilter !== "all") query = query.eq("expense_type_id", typeFilter);
    if (personFilter !== "all") query = query.eq("person_id", personFilter);
    if (showInterestOnly) query = query.gt("interest_amount", 0);

    const { data } = await query;
    
    if (data) {
      const csvData = data.map((t) => ({
        Data: format(new Date(t.date), "dd/MM/yyyy"),
        Valor: formatCurrencyForCSV(Number(t.amount)),
        Juros: t.interest_amount ? formatCurrencyForCSV(Number(t.interest_amount)) : "0,00",
        Categoria: t.expense_categories?.name || "-",
        Tipo: t.expense_types?.name || "-",
        Responsável: t.people?.name || "-",
        Descrição: t.description || "-",
      }));
      exportToCSV(csvData, "despesas", ["Data", "Valor", "Juros", "Categoria", "Tipo", "Responsável", "Descrição"]);
      toast.dismiss();
      toast.success("Exportado!");
    }
    setConfirmCsvOpen(false);
  };

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };

  if (isInitialLoad)
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );

  return (
    <div className="space-y-4 sm:space-y-6">
      {budgets.map((budget) => {
        const cat = categories.find((c) => c.id === budget.expense_category_id);
        if (!cat) return null;
        const spent = transactions
          .filter((t) => t.expense_category_id === budget.expense_category_id)
          .reduce((sum, t) => sum + parseFloat(t.amount.toString()), 0);
        return (
          <BudgetAlert
            key={budget.id}
            categoryName={cat.name}
            spent={spent}
            limit={budget.limit_amount}
            color={cat.color}
            threshold={budget.alert_threshold}
          />
        );
      })}

      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Saídas</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie seus gastos e despesas mensais
          </p>
        </div>

        <div className="flex flex-col gap-2 w-full">
          <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !dateRange && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateRange?.from
                  ? dateRange.to
                    ? `${format(dateRange.from, "dd/MM/yyyy")} - ${format(
                      dateRange.to,
                      "dd/MM/yyyy"
                    )}`
                    : format(dateRange.from, "dd/MM/yyyy")
                  : "Selecione um período"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              {!showCalendar ? (
                <div className="flex flex-col p-2 min-w-[220px]">
                  <Button
                    variant="ghost"
                    className="justify-start text-left h-9"
                    onClick={() => {
                      setPresetRange("thisMonth");
                      setIsPopoverOpen(false);
                    }}
                  >
                    Mês Atual
                  </Button>
                  <Button
                    variant="ghost"
                    className="justify-start text-left h-9"
                    onClick={() => {
                      setPresetRange("lastMonth");
                      setIsPopoverOpen(false);
                    }}
                  >
                    Mês Anterior
                  </Button>
                  <Button
                    variant="ghost"
                    className="justify-start text-left h-9"
                    onClick={() => {
                      setPresetRange("thisYear");
                      setIsPopoverOpen(false);
                    }}
                  >
                    Este Ano
                  </Button>
                  <div className="my-2 border-t" />
                  <Button
                    variant="secondary"
                    className="justify-start text-left h-9"
                    onClick={() => setShowCalendar(true)}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" /> Selecionar Datas
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col">
                  <div className="flex items-center gap-2 p-2 border-b">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowCalendar(false)}
                      className="h-8 w-8"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm font-medium">Datas</span>
                  </div>
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={dateRange?.from}
                    selected={dateRange}
                    onSelect={setDateRange}
                    numberOfMonths={1}
                    locale={ptBR}
                  />
                </div>
              )}
            </PopoverContent>
          </Popover>

          <div className="flex flex-wrap gap-2 w-full">
            <Button
              variant={showFilters ? "secondary" : "outline"}
              onClick={() => setShowFilters(!showFilters)}
              className="flex-1 min-w-[100px]"
            >
              <Filter className="h-4 w-4 mr-2" /> Filtros
            </Button>
            <Button
              variant="outline"
              onClick={openCsvConfirm}
              disabled={filteredTransactions.length === 0}
              className="flex-1 min-w-[100px]"
            >
              <Download className="h-4 w-4 mr-2" /> CSV
            </Button>
            <Button 
              className="flex-auto min-w-[100px] gap-2 font-bold h-11"
              onClick={handleNewExpenseClick}
            >
              <Plus className="h-5 w-5" /> Nova Saída
            </Button>
         <Dialog
              open={dialogOpen}
              onOpenChange={(open) => {
                setDialogOpen(open);
                if (!open) setEditingId(null);
              }}
            >
              <DialogContent className="w-[calc(100%-20px)] sm:max-w-lg rounded-lg">
                <DialogHeader>
                  <DialogTitle>
                    {editingId ? "Editar Detalhes" : "Nova Despesa"}
                  </DialogTitle>
                </DialogHeader>

                <TransactionForm
                  type="expense"
                  people={people}
                  categories={categories.filter((c) => !c.is_credit_card)}
                  expenseTypes={expenseTypes}
                  onSave={handleSave}
                  onCancel={() => setDialogOpen(false)}
                  isEditing={!!editingId}
                  initialData={initialDataForForm}
                />
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      <Card className="border-none shadow-none sm:border sm:shadow-sm bg-transparent sm:bg-card">
        <CardHeader className="px-0 sm:px-6 pt-0 sm:pt-6">
          <CardTitle className="hidden sm:block">Histórico de Saídas</CardTitle>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          {showFilters && (
            <div className="flex flex-col gap-3 mb-6 p-4 bg-background border rounded-lg shadow-sm animate-in fade-in slide-in-from-top-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1.5 block">
                    Categoria
                  </label>
                  <Select
                    value={categoryFilter}
                    onValueChange={setCategoryFilter}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          <div className="flex items-center gap-2">
                            <div
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: c.color }}
                            />
                            {c.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1.5 block">
                    Pessoa
                  </label>
                  <Select value={personFilter} onValueChange={setPersonFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {people.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end pb-1">
                  <div className="flex items-center space-x-2 border p-2 rounded-md bg-background w-full h-9">
                    <Switch
                      id="interest-filter"
                      checked={showInterestOnly}
                      onCheckedChange={setShowInterestOnly}
                    />
                    <Label
                      htmlFor="interest-filter"
                      className="cursor-pointer text-xs"
                    >
                      Apenas com juros
                    </Label>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className={cn("transition-opacity duration-300", loading ? "opacity-60 pointer-events-none" : "opacity-100")}>
          {totalInterest > 0 && (
            <div className="mb-4 p-3 border border-red-200 bg-red-50 dark:bg-red-900/20 rounded-lg flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
                <TrendingUp className="h-4 w-4" />
                <span className="font-medium">Juros pagos no período</span>
              </div>
              <span className="font-bold">{formatCurrency(totalInterest)}</span>
            </div>
          )}

          {Object.keys(totalByCategory).length > 0 && (
            <div className="grid grid-cols-1 gap-4 mb-6">
              <Card className="bg-muted/30 border-none shadow-none">
                <CardContent className="p-4">
                  <div 
                    className="flex items-center justify-between cursor-pointer"
                    onClick={() => setShowCategoryTotals(!showCategoryTotals)}
                  >
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Total por Categoria
                    </h3>
                    {showCategoryTotals ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                  {showCategoryTotals && (
                  <div className="space-y-2 mt-3 animate-in slide-in-from-top-2 fade-in duration-300">
                    {Object.entries(totalByCategory).map(([cat, total]) => {
                      const category = categories.find((c) => c.name === cat);
                      return (
                        <div
                          key={cat}
                          className="flex justify-between items-center p-2 bg-background rounded text-sm border"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {category && (
                              <div
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: category.color }}
                              />
                            )}
                            <span className="font-medium truncate">{cat}</span>
                          </div>
                          <span className="font-bold text-red-600">
                            {formatCurrency(total)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {filteredTransactions.length > 0 ? (
            <div className="space-y-3">
              {filteredTransactions.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col sm:flex-row rounded-lg border bg-card p-3 gap-3 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex flex-1 items-start gap-3 min-w-0">
                    <div
                      className="h-10 w-1 rounded-full hidden sm:block shrink-0"
                      style={{ backgroundColor: t.expense_categories?.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <span className="font-bold text-base">
                          {formatCurrency(t.amount)}
                        </span>
                      {t.linked_scheduled_transaction_id ? (
                        <span className="text-[10px] font-bold text-cyan-700 bg-cyan-100 dark:bg-cyan-900/30 px-2 py-0.5 rounded-full border border-cyan-200 dark:text-cyan-300 dark:border-cyan-800 flex items-center">
                          <CalendarClock className="h-3 w-3 inline mr-1" />
                          Agendamento
                        </span>
                      ) : t.paid_items_details && t.paid_items_details.length > 0 ? (
                        t.description?.toLowerCase().includes("fatura") ? (
                          <span className="text-[10px] font-bold text-green-700 bg-green-100 dark:bg-green-900/30 px-2 py-0.5 rounded-full border border-green-200 dark:text-green-300 dark:border-green-800">
                            <Receipt className="h-3 w-3 inline mr-1" />
                            Pagamento de Fatura
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-cyan-700 bg-cyan-100 dark:bg-cyan-900/30 px-2 py-0.5 rounded-full border border-cyan-200 dark:text-cyan-300 dark:border-cyan-800 flex items-center">
                            <CalendarClock className="h-3 w-3 inline mr-1" />
                            Agendamento
                          </span>
                        )
                      ) : null}
                        {!!t.total_installments && t.total_installments > 1 && (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-bold text-blue-600 bg-blue-100 dark:bg-blue-900/30 px-2 py-0.5 rounded-full border border-blue-200">
                              <Layers className="h-3 w-3 inline mr-1" />
                              {t.installment_number}/{t.total_installments}
                            </span>
                          </div>
                        )}
                        {!t.total_installments &&
                          categories.find((c) => c.id === t.expense_category_id)
                            ?.is_credit_card && (
                            <span className="text-[10px] font-bold text-purple-600 bg-purple-100 dark:bg-purple-900/30 px-2 py-0.5 rounded-full border border-purple-200">
                              <CreditCard className="h-3 w-3 inline mr-1" />{" "}
                              Cartão
                            </span>
                          )}
                        {!!t.interest_amount && t.interest_amount > 0 && (
                          <span className="text-[10px] font-medium text-red-600 bg-red-100 dark:bg-red-900/30 px-1.5 py-0.5 rounded-full">
                            <AlertCircle className="h-2.5 w-2.5 inline mr-1" />+
                            {formatCurrency(t.interest_amount)}
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground px-1.5 py-0.5 bg-muted rounded-full truncate">
                          {t.expense_categories?.name}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate mb-1">
                        {t.expense_types?.name && `${t.expense_types.name} • `}
                        {t.people?.name && `${t.people.name} • `}
                        {format(new Date(t.date), "dd/MM/yy")}
                      </div>
                      {t.description && (
                        <div className="text-sm truncate opacity-70 italic">
                          {t.description}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto mt-1 sm:mt-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEdit(t)}
                      className="flex-1 sm:flex-none border sm:border-none h-8 text-xs font-medium"
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1.5 sm:mr-0" />{" "}
                      <span className="sm:hidden">Editar</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteClick(t)}
                      className="flex-1 sm:flex-none text-destructive border sm:border-none h-8 text-xs font-medium"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1.5 sm:mr-0" />{" "}
                      <span className="sm:hidden">Excluir</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-32 items-center justify-center text-muted-foreground text-sm border-2 border-dashed rounded-lg">
              Poxa, nenhuma despesa encontrada para este período.
            </div>
          )}

          {totalCount > 0 && (
            <div className="flex items-center justify-between space-x-2 py-4">
              <div className="text-sm text-muted-foreground">
                <span className="hidden sm:inline">
                  Mostrando {((currentPage - 1) * ITEMS_PER_PAGE) + 1} a {Math.min(currentPage * ITEMS_PER_PAGE, totalCount)} de {totalCount} registros
                </span>
                <span className="sm:hidden">
                  Pág. {currentPage} de {totalPages}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  className="hidden h-8 w-8 p-0 lg:flex"
                  onClick={() => handlePageChange(1)}
                  disabled={currentPage === 1 || loading}
                >
                  <span className="sr-only">Ir para a primeira página</span>
                  <ChevronsLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  className="h-8 w-8 p-0"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1 || loading}
                >
                  <span className="sr-only">Ir para a página anterior</span>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="flex w-[100px] items-center justify-center text-sm font-medium">
                  Página {currentPage} de {totalPages}
                </div>
                <Button
                  variant="outline"
                  className="h-8 w-8 p-0"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages || loading}
                >
                  <span className="sr-only">Ir para a próxima página</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  className="hidden h-8 w-8 p-0 lg:flex"
                  onClick={() => handlePageChange(totalPages)}
                  disabled={currentPage === totalPages || loading}
                >
                  <span className="sr-only">Ir para a última página</span>
                  <ChevronsRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
          </div>
        </CardContent>
      </Card>



      <ConfirmationDialog
        isOpen={!!transactionToDelete}
        onOpenChange={(open) => !open && setTransactionToDelete(null)}
        title="Excluir Registro?"
        onConfirm={onDeleteConfirm}
        confirmText="Sim, excluir"
        isConfirming={isActionLoading}
        variant="destructive"
      >
        {transactionToDelete?.paid_items_details && transactionToDelete.paid_items_details.length > 0 ? ( // Se é um pagamento de agendamento/fatura
          <div className="space-y-4">
            <p>
              Este registro é um pagamento de agendamento.
            </p>
            <div className="flex items-start space-x-2 border p-3 rounded-md bg-muted/30">
                <Checkbox 
                    id="restore-schedule" 
                    checked={restoreSchedule} 
                    onCheckedChange={(checked) => setRestoreSchedule(checked as boolean)}
                    className="mt-0.5"
                />
                <div className="grid gap-1.5 leading-none">
                    <label
                        htmlFor="restore-schedule"
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                        Restaurar agendamento?
                    </label>
                    <p className="text-xs text-muted-foreground">
                        {restoreSchedule 
                            ? "O agendamento voltará para a lista de pendentes." 
                            : "O agendamento NÃO será restaurado (apenas o histórico será apagado)."
                        }
                    </p>
                </div>
            </div>
          </div>
        ) : transactionToDelete?.transaction_group_id ? (
            <div className="space-y-4 pt-2">
              <p>Este gasto faz parte de uma compra parcelada.</p>
              <p className="font-bold text-foreground">O que deseja fazer?</p>
              <RadioGroup
                value={deleteMode}
                onValueChange={(v: "single" | "group") => setDeleteMode(v)}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center space-x-2 border p-3 rounded-lg">
                  <RadioGroupItem value="group" id="r-group" />
                  <Label htmlFor="r-group" className="cursor-pointer flex-1 font-bold">
                    Excluir TODA a compra (todas parcelas)
                  </Label>
                </div>
                <div className="flex items-center space-x-2 border p-3 rounded-lg">
                  <RadioGroupItem value="single" id="r-single" />
                  <Label htmlFor="r-single" className="cursor-pointer flex-1">
                    Excluir apenas esta parcela
                  </Label>
                </div>
              </RadioGroup>
            </div>
        ) : (
          <p>Deseja remover este registro permanentemente de suas saídas?</p>
        )}
      </ConfirmationDialog>

      <ConfirmationDialog
        isOpen={confirmCsvOpen}
        onOpenChange={setConfirmCsvOpen}
        title="Baixar Relatório?"
        description="Deseja exportar as despesas deste período para um arquivo Excel/CSV?"
        onConfirm={executeExportCSV}
        confirmText="Sim, baixar"
      />

      <OnboardingAlert
        isOpen={missingPersonAlert}
        onOpenChange={() => setMissingPersonAlert(false)}
        title="Cadastre uma Pessoa ou Conta"
        actionText="Ir para Configurações"
        onAction={() => {
          setMissingPersonAlert(false);
          navigate('/settings?tab=people');
        }}
      >
        <p>Para registrar uma saída, é necessário identificar quem realizou o gasto.</p>
        <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md">
          <li>Vá para <Link to="/settings?tab=people" onClick={() => setMissingPersonAlert(false)} className="font-bold text-primary hover:underline">Configurações</Link>.</li>
          <li>Cadastre uma nova <strong>Pessoa</strong>.</li>
        </ol>
      </OnboardingAlert>

      <OnboardingAlert
        isOpen={missingCategoryAlert}
        onOpenChange={() => setMissingCategoryAlert(false)}
        title="Cadastre uma Categoria de Despesa"
        actionText="Ir para Configurações"
        onAction={() => {
          setMissingCategoryAlert(false);
          navigate('/settings?tab=expense-categories');
        }}
      >
        <p>Para registrar uma saída comum (dinheiro/débito), você precisa de uma categoria que <strong>não seja</strong> cartão de crédito.</p>
        <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md">
          <li>Vá para <Link to="/settings?tab=expense-categories" onClick={() => setMissingCategoryAlert(false)} className="font-bold text-primary hover:underline">Configurações</Link>.</li>
          <li>Cadastre uma nova <strong>Categoria de Despesa</strong> (ex: Alimentação, Transporte).</li>
          <li>Certifique-se de que a opção "É Cartão de Crédito?" <strong>esteja desmarcada</strong>.</li>
        </ol>
      </OnboardingAlert>

      <FinancialLoadingOverlay
        isSaving={isActionLoading}
        hasError={hasError}
        isSuccess={isSuccess}
        text={loadingText || "PROCESSANDO..."}
        successText={successText}
        errorText={errorText}
      />
    </div>
  );
}
