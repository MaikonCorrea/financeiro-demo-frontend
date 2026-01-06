import { useEffect, useState, useMemo } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { 
  Clock, 
  XCircle, 
  X, 
  CheckCircle, 
  AlertTriangle, 
  CalendarDays, 
  CreditCard,  
  TrendingUp,
  Filter
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO, differenceInDays, isBefore, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PaymentModal } from "./PaymentModal";
import { toast } from "sonner";
import { InvoicePaymentModal } from "@/components/modals/InvoicePaymentModal";
import { useUpcomingBills, ScheduledTransaction, BillGroup, DisplayItem } from "@/hooks/useUpcomingBills";
import { useNavigate } from "react-router-dom";
import { useNotificationSettings } from "@/hooks/useNotificationSettings";

interface Props {
  onTransactionUpdate?: () => void;
  isPrivacyMode?: boolean;
}

export function UpcomingBillsAlert({ onTransactionUpdate, isPrivacyMode = false }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const {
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
    totalUpcomingExpenses,
    totalPendingIncomes,
    refresh
  } = useUpcomingBills();
  
  // Controles de visibilidade
  const [showOverdue, setShowOverdue] = useState(true);
  const [showIncomes, setShowIncomes] = useState(true);
  const {
    settings: notificationSettings,
    updateSettings,
    loading: isLoadingSettings,
  } = useNotificationSettings();

  // States para Pagamento Individual
  const [selectedTransaction, setSelectedTransaction] = useState<ScheduledTransaction | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const [invoicePaymentData, setInvoicePaymentData] = useState<any | null>(null);
  const [isInvoicePaymentOpen, setIsInvoicePaymentOpen] = useState(false);

  const overdueRegularExpenses = useMemo(() => 
    overdueExpenses.filter(item => !('isGroup' in item))
  , [overdueExpenses]);

  const totalOverdueRegularExpenses = useMemo(() => 
    overdueRegularExpenses.reduce((sum, item) => sum + item.amount, 0)
  , [overdueRegularExpenses]);


  useEffect(() => {
    if (user) {
      setShowOverdue(true);
      setShowIncomes(true);
    }
  }, [user, daysAhead]); 

  const formatCurrency = (value: number, forceShow = false) => {
    if (isPrivacyMode && !forceShow) return "R$ ••••,••";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const today = startOfDay(new Date());

  const handleDismissUpcoming = async () => {
    if (!user || !notificationSettings || !updateSettings) return;

    const newSettings = {
      ...notificationSettings,
      alerts: {
        ...notificationSettings.alerts,
        upcoming_bills: false,
      },
    };

    const { success } = await updateSettings(newSettings);

    if (!success) {
      toast.error("Erro ao salvar preferência.");
    }
  };

  const handlePayClick = async (item: DisplayItem) => {
    if ('isGroup' in item) {
      // Pagamento em Lote (Fatura)
      const billGroup = item as BillGroup;
      setInvoicePaymentData({
        categoryId: billGroup.categoryId,
        categoryName: billGroup.categoryName,
        items: billGroup.items,
        dueDate: billGroup.next_execution_date,
        amount: billGroup.amount,
      });
      setIsInvoicePaymentOpen(true);
    } else {
      // Pagamento Individual
      setSelectedTransaction(item);
      setShowPaymentModal(true);
    }
  };

  const handlePaymentSuccess = () => {
    refresh();
    if (onTransactionUpdate) {
      onTransactionUpdate();
    }
  };

  if (loading) return null;

  if (overdueRegularExpenses.length === 0 && upcomingExpenses.length === 0 && pendingIncomes.length === 0 && hiddenExpensesCount === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-2">
          <h2 className="text-base font-semibold sm:text-lg">Alertas de Contas</h2>
          
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="w-full sm:w-auto gap-1.5">
                  <Filter className="h-4 w-4" />
                  Filtros
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[260px] p-4" align="end">
                <div className="space-y-4">
                  <h4 className="font-medium leading-none text-center border-b pb-3">Filtros de Alertas</h4>
                  <div className="grid gap-2">
                    <Label htmlFor="type-filter" className="text-xs font-semibold text-muted-foreground">Tipo de Lançamento</Label>
                    <Select value={filterType} onValueChange={(v: any) => { setFilterType(v); setFilterCategory("all"); }}>
                      <SelectTrigger id="type-filter" className="w-full h-9">
                        <SelectValue placeholder="Tipo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="expense">Despesas</SelectItem>
                        <SelectItem value="income">Receitas</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="category-filter" className="text-xs font-semibold text-muted-foreground">Categoria</Label>
                    <Select value={filterCategory} onValueChange={setFilterCategory} disabled={availableCategories.length === 0}>
                      <SelectTrigger id="category-filter" className="w-full h-9">
                        <SelectValue placeholder="Categoria" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas Categorias</SelectItem>
                        {availableCategories.map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            <Select value={daysAhead} onValueChange={setDaysAhead}>
              <SelectTrigger className="h-9 w-full sm:w-[150px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">Próximos 3 dias</SelectItem>
                <SelectItem value="5">Próximos 5 dias</SelectItem>
                <SelectItem value="7">Próximos 7 dias</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      {/* Alerta de Despesas Vencidas */}
      {overdueRegularExpenses.length > 0 && showOverdue && (
        <Alert variant="destructive" className="relative border pr-10">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-2 top-2 h-6 w-6 hover:bg-destructive/20"
            onClick={() => setShowOverdue(false)}
          >
            <X className="h-4 w-4" />
          </Button>
          <XCircle className="h-4 w-4" />
          <AlertTitle className="text-sm font-bold sm:text-base">
            Despesas Vencidas ({overdueRegularExpenses.length}) - Total: {formatCurrency(totalOverdueRegularExpenses)}
          </AlertTitle>
          <AlertDescription>
            <div className="mt-2 max-h-[200px] space-y-1.5 overflow-y-auto pr-2">
              {overdueRegularExpenses.filter(t => t.amount > 0.01).map(item => {
                const isGroup = 'isGroup' in item;
                return (
                  <div key={isGroup ? item.id : (item as ScheduledTransaction).id} className="flex items-center justify-between gap-2 rounded-md bg-destructive/10 p-1.5 text-xs sm:p-2 sm:text-sm">
                    <div
                      className="min-w-0 flex-1 cursor-pointer hover:bg-destructive/20 -m-1.5 p-1.5 rounded-md transition-colors"
                      onClick={() => navigate('/scheduled?tab=expenses')}
                    >
                      <div className="flex items-center gap-1.5">
                        {isGroup && <CreditCard className="h-3 w-3 text-destructive" />}
                        <p className="truncate font-medium">
                          {isGroup 
                            ? `Fatura ${item.categoryName}` 
                            : (item as ScheduledTransaction).description || "Despesa agendada"}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {item.next_execution_date ? format(parseISO(item.next_execution_date), "dd/MM", { locale: ptBR }) : "N/A"}
                        {isGroup 
                          ? ` • ${(item as BillGroup).items.length} lançamentos`
                          : (item as ScheduledTransaction).expense_categories && ` • ${(item as ScheduledTransaction).expense_categories?.name}`
                        }
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="whitespace-nowrap text-xs font-bold text-destructive sm:text-sm">
                        {formatCurrency(Number(item.amount))}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => handlePayClick(item)}
                      >
                        <CheckCircle className="h-3 w-3 sm:mr-1" />
                        <span className="hidden sm:inline">Pagar</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Alerta de Despesas Próximas */}
      {upcomingExpenses.length > 0 && !isLoadingSettings && notificationSettings?.alerts.upcoming_bills ? (
        <Alert className="relative border border-warning/50 bg-warning/5 pr-10">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-2 top-2 h-6 w-6 hover:bg-warning/20"
            onClick={handleDismissUpcoming}
          >
            <X className="h-4 w-4" />
          </Button>
          <Clock className="h-4 w-4 text-warning" />
          <AlertTitle className="text-sm font-bold text-warning sm:text-base">
            Despesas a Vencer ({upcomingExpenses.length}) - Total: {formatCurrency(totalUpcomingExpenses)}
          </AlertTitle>
          <AlertDescription>
            <div className="mt-2 max-h-[200px] space-y-1.5 overflow-y-auto pr-2">
              {upcomingExpenses.filter(t => t.amount > 0.01).map(item => {
                const nextDate = parseISO(item.next_execution_date!);
                const daysDiff = differenceInDays(nextDate, today);
                const isGroup = 'isGroup' in item;
                
                return (
                  <div key={isGroup ? item.id : (item as ScheduledTransaction).id} className="flex items-center justify-between gap-2 rounded-md bg-warning/10 p-1.5 text-xs sm:p-2 sm:text-sm">
                    <div
                      className="min-w-0 flex-1 cursor-pointer hover:bg-warning/20 -m-1.5 p-1.5 rounded-md transition-colors"
                      onClick={() => navigate('/scheduled?tab=expenses')}
                    >
                      <div className="flex items-center gap-1.5">
                        {isGroup && <CreditCard className="h-3 w-3 text-warning" />}
                        <p className="truncate font-medium text-foreground">
                          {isGroup 
                            ? `Fatura ${item.categoryName}`
                            : (item as ScheduledTransaction).description || "Despesa agendada"}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {daysDiff === 0 ? "Hoje" : daysDiff === 1 ? "Amanhã" : `${daysDiff}d`} - {format(nextDate, "dd/MM", { locale: ptBR })}
                        {isGroup 
                          ? ` • ${(item as BillGroup).items.length} itens`
                          : <>
                              {(item as ScheduledTransaction).expense_categories && ` • ${(item as ScheduledTransaction).expense_categories?.name}`}
                              {(item as ScheduledTransaction).expense_types && ` • ${(item as ScheduledTransaction).expense_types?.name}`}
                            </>
                        }
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="whitespace-nowrap text-xs font-bold text-foreground sm:text-sm">
                        {formatCurrency(Number(item.amount))}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => handlePayClick(item)}
                      >
                        <CheckCircle className="h-3 w-3 sm:mr-1" />
                        <span className="hidden sm:inline">Pagar</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        /* Estado Vazio Inteligente */
        upcomingExpenses.length === 0 && hiddenExpensesCount > 0 && !isLoadingSettings && notificationSettings?.alerts.upcoming_bills && (
          <Alert className="bg-muted/50 border-dashed">
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
            <AlertTitle className="text-sm font-semibold text-muted-foreground">
              Sem despesas nos próximos {daysAhead} dias
            </AlertTitle>
            <AlertDescription className="flex flex-col gap-2 mt-2">
              <span className="text-xs text-muted-foreground">
                Porém, você tem <strong>{hiddenExpensesCount}</strong> despesa(s) agendada(s) para os próximos 7 dias. Deseja visualizar?
              </span>
              <div className="flex gap-2">
                {parseInt(daysAhead) < 5 && (
                  <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setDaysAhead("5")}>
                    <CalendarDays className="h-3 w-3" /> Ver 5 dias
                  </Button>
                )}
                {parseInt(daysAhead) < 7 && (
                  <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setDaysAhead("7")}>
                    <CalendarDays className="h-3 w-3" /> Ver 7 dias
                  </Button>
                )}
              </div>
            </AlertDescription>
          </Alert>
        )
      )}

      {/* Alerta de Recebimentos */}
      {pendingIncomes.length > 0 && showIncomes && (
        <Alert className="relative border border-green-200 bg-green-50 pr-10 dark:bg-green-900/10 dark:border-green-800">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-2 top-2 h-6 w-6 hover:bg-green-200/50 dark:hover:bg-green-800/50"
            onClick={() => setShowIncomes(false)}
          >
            <X className="h-4 w-4" />
          </Button>
          <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
          <AlertTitle className="text-sm font-bold text-green-700 dark:text-green-400 sm:text-base">
            Recebimentos Previstos ({pendingIncomes.length}) - Total: {formatCurrency(totalPendingIncomes)}
          </AlertTitle>
          <AlertDescription>
            <div className="mt-2 max-h-[200px] space-y-1.5 overflow-y-auto pr-2">
              {pendingIncomes.filter(t => t.amount > 0.01).map(item => {
                const nextDate = parseISO(item.next_execution_date!);
                const daysDiff = differenceInDays(nextDate, today);
                const isOverdue = isBefore(nextDate, today);
                
                return (
                  <div key={(item as ScheduledTransaction).id} className="flex items-center justify-between gap-2 rounded-md bg-green-100/50 dark:bg-green-900/20 p-1.5 text-xs sm:p-2 sm:text-sm">
                    <div
                      className="min-w-0 flex-1 cursor-pointer hover:bg-green-100/80 dark:hover:bg-green-900/40 -m-1.5 p-1.5 rounded-md transition-colors"
                      onClick={() => navigate('/scheduled?tab=incomes')}
                    >
                      <p className="truncate font-medium text-foreground">
                        {(item as ScheduledTransaction).description || "Receita agendada"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isOverdue ? "Atrasado" : daysDiff === 0 ? "Hoje" : daysDiff === 1 ? "Amanhã" : `${daysDiff}d`} - {format(nextDate, "dd/MM", { locale: ptBR })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="whitespace-nowrap text-xs font-bold text-green-700 dark:text-green-400 sm:text-sm">
                        {formatCurrency(Number(item.amount))}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs border-green-200 hover:bg-green-100 dark:border-green-800 dark:hover:bg-green-900/30"
                        onClick={() => handlePayClick(item)}
                      >
                        <CheckCircle className="h-3 w-3 sm:mr-1" />
                        <span className="hidden sm:inline">Receber</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Modal de Pagamento Individual */}
      <PaymentModal
        transaction={selectedTransaction}
        open={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        onSuccess={handlePaymentSuccess}
      />

      <InvoicePaymentModal
        isOpen={isInvoicePaymentOpen}
        onOpenChange={setIsInvoicePaymentOpen}
        invoiceData={invoicePaymentData}
        onSuccess={handlePaymentSuccess}
      />
    </div>
  );
}