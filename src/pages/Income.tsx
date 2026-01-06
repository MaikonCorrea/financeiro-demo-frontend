import { useEffect, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Download,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  CalendarClock,
  ArrowDown,
  ArrowUp,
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
import { TransactionForm, TransactionFormData } from "@/components/TransactionForm";
import { ConfirmationDialog } from "@/components/modals/ConfirmationDialog";
import { useTransactionDeletion } from "@/hooks/useTransactionDeletion";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { useDate } from "@/contexts/DateContext";
import { OnboardingAlert } from "@/components/modals/OnboardingAlert";

interface Transaction {
  id: string;
  amount: number;
  date: string;
  description: string | null;
  person_id: string | null;
  income_category_id: string | null;
  people?: { name: string };
  income_categories?: { name: string };
  paid_items_details?: Record<string, unknown>[] | null;
  linked_scheduled_transaction_id?: string | null;
  created_at?: string;
}

interface Person {
  id: string;
  name: string;
}
interface IncomeCategory {
  id: string;
  name: string;
}

export default function Income() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [categories, setCategories] = useState<IncomeCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [confirmCsvOpen, setConfirmCsvOpen] = useState(false);
  const [missingPersonAlert, setMissingPersonAlert] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: string }>({ key: 'created_at', direction: 'descending' });
  
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const ITEMS_PER_PAGE = 5;

  const { dateRange, setDateRange, setPresetRange } = useDate();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);

  // Resetar página quando filtros mudam
  useEffect(() => {
    setCurrentPage(1);
  }, [dateRange, categoryFilter, personFilter, sortConfig]);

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
        .select("*, people(name), income_categories(name)", { count: 'exact' })
        .eq("user_id", user!.id)
        .eq("type", "income")
        .gte("date", format(startDate, "yyyy-MM-dd"))
        .lte("date", format(endDate, "yyyy-MM-dd"));

      if (categoryFilter !== "all") {
        query = query.eq("income_category_id", categoryFilter);
      }
      if (personFilter !== "all") {
        query = query.eq("person_id", personFilter);
      }

      if (sortConfig.key === 'amount' || sortConfig.key === 'date' || sortConfig.key === 'description' || sortConfig.key === 'created_at') {
        query = query.order(sortConfig.key, { ascending: sortConfig.direction === 'ascending' });
      } else {
        query = query.order("created_at", { ascending: false });
      }

      query = query.range(from, to);

      const [transactionsResult, peopleResult, categoriesResult] =
        await Promise.all([
          query,
          supabase.from("people").select("*").eq("user_id", user!.id),
          supabase.from("income_categories").select("*").eq("user_id", user!.id),
        ]);

      if (transactionsResult.error) throw transactionsResult.error;
      if (peopleResult.error) throw peopleResult.error;
      if (categoriesResult.error) throw categoriesResult.error;

      if (transactionsResult.data) setTransactions(transactionsResult.data);
      if (transactionsResult.count !== null) setTotalCount(transactionsResult.count);
      if (peopleResult.data) setPeople(peopleResult.data);
      if (categoriesResult.data) setCategories(categoriesResult.data);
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
    if (user && dateRange?.from) {
      loadData();
    }
  }, [user, currentPage, dateRange, categoryFilter, personFilter, sortConfig]);

  useEffect(() => {
    if (!isPopoverOpen) setShowCalendar(false);
  }, [isPopoverOpen]);

  const initialDataForForm = useMemo(() => {
    if (!editingId) return undefined;
    const transactionToEdit = transactions.find((t) => t.id === editingId);
    if (!transactionToEdit) return undefined;

    return {
      amount: transactionToEdit.amount.toString(),
      date: transactionToEdit.date,
      description: transactionToEdit.description || "",
      person_id: transactionToEdit.person_id || "",
      category_id: transactionToEdit.income_category_id || "",
    };
  }, [editingId, transactions]);

  const handleSave = async (data: TransactionFormData) => {
    const payload = {
      user_id: user!.id,
      type: "income" as const,
      amount: parseFloat(data.amount),
      date: data.date,
      description: data.description || null,
      person_id: data.person_id,
      income_category_id: data.category_id,
    };

    if (editingId) {
      await supabase.from("transactions").update(payload).eq("id", editingId);
      toast.success("Atualizado com sucesso!");
    } else {
      await supabase.from("transactions").insert([payload]);
      toast.success("Adicionado com sucesso!");
    }
    setDialogOpen(false);
    setEditingId(null);
    loadData();
  };

  const handleEdit = (transaction: Transaction) => {
    setEditingId(transaction.id);
    setDialogOpen(true);
  };

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);

  const filteredTransactions = transactions;

  const totalByCategory = filteredTransactions.reduce((acc, t) => {
    const name = t.income_categories?.name;
    if (name) {
      if (!acc[name]) acc[name] = 0;
      acc[name] += Number(t.amount);
    }
    return acc;
  }, {} as Record<string, number>);

  const sortedTransactions = useMemo(() => {
    const sortableItems = [...filteredTransactions];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        const { key, direction } = sortConfig;
        let aValue: any;
        let bValue: any;

        switch (key) {
            case 'amount':
                aValue = a.amount;
                bValue = b.amount;
                break;
            case 'date':
                aValue = new Date(a.date).getTime();
                bValue = new Date(b.date).getTime();
                break;
            case 'description':
                aValue = a.description || '';
                bValue = b.description || '';
                break;
            case 'category':
                aValue = a.income_categories?.name || '';
                bValue = b.income_categories?.name || '';
                break;
            case 'person':
                aValue = a.people?.name || '';
                bValue = b.people?.name || '';
                break;
            case 'created_at':
                aValue = a.created_at ? new Date(a.created_at).getTime() : 0;
                bValue = b.created_at ? new Date(b.created_at).getTime() : 0;
                break;
            default:
                return 0;
        }

        if (aValue < bValue) {
          return direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [filteredTransactions, sortConfig]);

  const openCsvConfirm = () => setConfirmCsvOpen(true);
  const executeExportCSV = async () => {
    toast.loading("Gerando CSV...");
    const startDate = dateRange?.from;
    const endDate = dateRange?.to || dateRange?.from;
    
    let query = supabase
      .from("transactions")
      .select("*, people(name), income_categories(name)")
      .eq("user_id", user!.id)
      .eq("type", "income")
      .gte("date", format(startDate!, "yyyy-MM-dd"))
      .lte("date", format(endDate!, "yyyy-MM-dd"));

    if (categoryFilter !== "all") query = query.eq("income_category_id", categoryFilter);
    if (personFilter !== "all") query = query.eq("person_id", personFilter);

    const { data } = await query;
    
    if (data) {
      const csvData = data.map((t) => ({
        Data: format(new Date(t.date), "dd/MM/yyyy"),
        Valor: formatCurrencyForCSV(Number(t.amount)),
        Categoria: t.income_categories?.name || "-",
        Pessoa: t.people?.name || "-",
        Descrição: t.description || "-",
      }));
      exportToCSV(csvData, "entradas", ["Data", "Valor", "Categoria", "Pessoa", "Descrição"]);
      toast.dismiss();
      toast.success("Exportado!");
    }
    setConfirmCsvOpen(false);
  };

  const handleNewTransactionClick = () => {
    if (people.length === 0) {
      setDialogOpen(false);
      setMissingPersonAlert(true);
      return;
    }
    setEditingId(null);
    setDialogOpen(true);
  };

  const SortableTableHead = ({ children, columnKey, className }: { children: React.ReactNode, columnKey: string, className?: string }) => {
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
        <TableHead onClick={handleClick} className={cn("cursor-pointer hover:bg-muted/50 transition-colors select-none", className)}>
            <div className="flex items-center gap-2">
                {children}
                {isSorted && (direction === 'ascending' ? <ArrowUp className="h-3 w-3 text-muted-foreground" /> : <ArrowDown className="h-3 w-3 text-muted-foreground" />)}
            </div>
        </TableHead>
    );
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
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Entradas</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie suas receitas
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
              disabled={totalCount === 0}
              className="flex-1 min-w-[100px]"
            >
              <Download className="h-4 w-4 mr-2" /> CSV
            </Button>
            <Button
              className="flex-auto min-w-[100px] gap-2 font-bold"
              onClick={handleNewTransactionClick}
            >
              <Plus className="h-4 w-4" /> Nova Entrada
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
                    {editingId ? "Editar Entrada" : "Nova Entrada"}
                  </DialogTitle>
                  <DialogDescription className="hidden">
                    Dados da transação
                  </DialogDescription>
                </DialogHeader>

                <TransactionForm
                  type="income"
                  people={people}
                  categories={categories}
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
          <CardTitle className="text-lg hidden sm:block">
            Histórico de Entradas
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          {showFilters && (
            <div className="flex flex-col gap-3 mb-6 p-4 bg-background border rounded-lg shadow-sm animate-in fade-in slide-in-from-top-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1.5 block">
                    Filtrar por Categoria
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
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1.5 block">
                    Filtrar por Pessoa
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
              </div>
            </div>
          )}

          <div className={cn("transition-opacity duration-300", loading ? "opacity-60 pointer-events-none" : "opacity-100")}>
            {totalCount > 0 ? (
            <>
            {/* Desktop Table View */}
            <div className="hidden md:block rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead columnKey="date">Data</SortableTableHead>
                    <SortableTableHead columnKey="description">Descrição</SortableTableHead>
                    <SortableTableHead columnKey="category">Categoria</SortableTableHead>
                    <SortableTableHead columnKey="person">Pessoa</SortableTableHead>
                    <SortableTableHead columnKey="amount">Valor</SortableTableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedTransactions.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell>{format(new Date(transaction.date), "dd/MM/yyyy")}</TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span>{transaction.description || "-"}</span>
                          {(transaction.linked_scheduled_transaction_id || (transaction.paid_items_details && transaction.paid_items_details.length > 0)) && (
                            <span className="text-[10px] font-bold text-cyan-700 bg-cyan-100 dark:bg-cyan-900/30 px-2 py-0.5 rounded-full border border-cyan-200 dark:text-cyan-300 dark:border-cyan-800 flex items-center w-fit mt-1">
                              <CalendarClock className="h-3 w-3 inline mr-1" />
                              Agendamento
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs px-2 py-1 rounded-full bg-primary/10 text-primary font-medium">
                          {transaction.income_categories?.name}
                        </span>
                      </TableCell>
                      <TableCell>{transaction.people?.name}</TableCell>
                      <TableCell className="font-bold text-green-600">
                        {formatCurrency(transaction.amount)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEdit(transaction)}
                            className="h-8 w-8"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteClick(transaction)}
                            className="h-8 w-8 text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden space-y-3">
              {sortedTransactions.map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex flex-col sm:flex-row rounded-lg border bg-card p-3 gap-3 transition-colors hover:bg-muted/50"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-base">
                          {formatCurrency(transaction.amount)}
                        </span>
                        {(transaction.linked_scheduled_transaction_id || (transaction.paid_items_details && transaction.paid_items_details.length > 0)) ? (
                          <span className="text-[10px] font-bold text-cyan-700 bg-cyan-100 dark:bg-cyan-900/30 px-2 py-0.5 rounded-full border border-cyan-200 dark:text-cyan-300 dark:border-cyan-800 flex items-center">
                            <CalendarClock className="h-3 w-3 inline mr-1" />
                            Agendamento
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary truncate max-w-[100px]">
                        {transaction.income_categories?.name}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2 mb-1">
                      <span className="truncate max-w-[120px] font-medium text-foreground/80">
                        {transaction.people?.name}
                      </span>
                      <span>•</span>
                      <span>
                        {format(new Date(transaction.date), "dd/MM/yy")}
                      </span>
                    </div>
                    {transaction.description && (
                      <div className="text-sm truncate">
                        {transaction.description}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 w-full sm:w-auto mt-1 sm:mt-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEdit(transaction)}
                      className="flex-1 sm:flex-none border sm:border-none h-8 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1.5 sm:mr-0" />{" "}
                      <span className="sm:hidden">Editar</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteClick(transaction)}
                      className="flex-1 sm:flex-none text-destructive border sm:border-none h-8 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1.5 sm:mr-0" />{" "}
                      <span className="sm:hidden">Excluir</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Controls */}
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
            </>
          ) : (
            <div className="text-center py-8 text-muted-foreground text-sm bg-background border rounded-lg">
              Nenhuma entrada encontrada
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
        isConfirming={isActionLoading}
        confirmText="Sim, excluir"
        variant="destructive"
      >
        {transactionToDelete?.paid_items_details && transactionToDelete.paid_items_details.length > 0 ? (
          <div className="space-y-4">
            <p>
              Este registro é um recebimento de um agendamento.
            </p>
            <div className="flex items-start space-x-2 border p-3 rounded-md bg-muted/30">
                <Checkbox 
                    id="restore-schedule-income" 
                    checked={restoreSchedule} 
                    onCheckedChange={(checked) => setRestoreSchedule(checked as boolean)}
                    className="mt-0.5"
                />
                <div className="grid gap-1.5 leading-none">
                    <label
                        htmlFor="restore-schedule-income"
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                        Restaurar agendamento?
                    </label>
                    <p className="text-xs text-muted-foreground">
                        {restoreSchedule ? "O agendamento voltará para a lista de pendentes." : "O agendamento NÃO será restaurado."}
                    </p>
                </div>
            </div>
          </div>
        ) : <p>Deseja remover este registro permanentemente de suas entradas?</p>}
      </ConfirmationDialog>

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
        <p>Para registrar uma entrada, é necessário identificar o beneficiário.</p>
        <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md">
          <li>Vá para <Link to="/settings?tab=people" onClick={() => setMissingPersonAlert(false)} className="font-bold text-primary hover:underline">Configurações</Link>.</li>
          <li>Cadastre uma nova <strong>Pessoa</strong>.</li>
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
