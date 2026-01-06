import { useEffect, useState, useMemo } from "react";
import { cn, formatInstallmentDescription, calculateFirstInstallmentDate, groupCreditCardTransactions } from "@/lib/utils";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CreditCard, PlusCircle, Settings, Layers, AlertCircle, FileText, ChevronDown, Pencil, ShoppingBag, Edit, Trash2, Archive, History, CheckCircle, ArrowRight, Check } from "lucide-react";
import { format, parseISO, setDate, subDays, isAfter, addMonths, startOfDay, isBefore, addWeeks, addDays, addYears, subMonths, isSameDay } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ptBR } from "date-fns/locale";
import { CreditCardDialog } from "@/components/CreditCardDialog";
import { OnboardingAlert } from "@/components/modals/OnboardingAlert";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useFinancialAction } from "@/hooks/useFinancialAction";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { InstallmentModal, InstallmentItem } from "@/components/InstallmentModal";
import { Switch } from "@/components/ui/switch";
import { ConfirmationDialog } from "@/components/modals/ConfirmationDialog";
import { InvoicePaymentModal } from "@/components/modals/InvoicePaymentModal";
import { useCreditCardForm } from "@/hooks/useCreditCardForm";
import { useCreditCardBill, BillItem } from "@/hooks/useCreditCardBill";

interface CreditCardScheduledTransaction extends BillItem {
  id: string;
  installment_number: number | null;
  total_installments: number | null;
  transaction_group_id?: string | null;
  start_date: string;
  expense_type_id: string | null;
  person_id: string | null;
  frequency?: string;
  remaining_occurrences?: number | null;
  occurrences: number | null;
  created_by_transaction_id?: string | null;
  expense_categories: {
    id: string;
    name: string;
    color: string;
    payment_day?: number;
    closing_days?: number;
  };
}

interface InvoicePaymentData {
  id: string;
  categoryName: string;
  categoryId: string;
  amount: number;
  dueDate: string;
  items: CreditCardScheduledTransaction[];
  totalPaid?: number;
}

export default function CreditCards() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const cardIdParam = searchParams.get("cardId");
  const tabParam = searchParams.get("tab");
  const [transactions, setTransactions] = useState<CreditCardScheduledTransaction[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCardId, setSelectedCardId] = useState<string>("");
  const [isDialogOpen, setIsCreditCardDialogOpen] = useState(false);
  const [missingCreditCardAlert, setMissingCreditCardAlert] = useState<"category" | "type" | null>(null);
  const [expenseCategories, setExpenseCategories] = useState<any[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<any[]>([]);
  const [people, setPeople] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState(tabParam || "invoices");
  const { getInvoices } = useCreditCardBill(transactions, payments);
  const [showAddCardForm, setShowAddCardForm] = useState(searchParams.get("add") === "true");
  
  const [editingCard, setEditingCard] = useState<any | null>(null);
  const [editCardData, setEditCardData] = useState({
    name: "",
    payment_day: "",
    closing_days: "",
    color: ""
  });

  const {
    formData: quickConfigData,
    setFormData: setQuickConfigData,
    touchedFields,
    handleBlur,
    isFormValid: isQuickConfigValid,
    saveCard,
    resetForm,
  } = useCreditCardForm();

  const [historyCard, setHistoryCard] = useState<any | null>(null);
  const [historyTransactions, setHistoryTransactions] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [cardToDelete, setCardToDelete] = useState<any | null>(null);

  const { execute: executeAction, isLoading: isActionLoading, ...actionState } = useFinancialAction();
  const [groupPaymentOpen, setGroupPaymentOpen] = useState(false);
  const [groupPaymentData, setGroupPaymentData] = useState<InvoicePaymentData | null>(null);

  const [editLaunchModalOpen, setEditLaunchModalOpen] = useState(false);
  const [editLaunchData, setEditLaunchData] = useState({
    groupId: "",
    description: "",
    amount: "",
    date: "",
    categoryId: "",
    typeId: "",
    personId: "",
    installmentsCount: 1,
    items: [] as CreditCardScheduledTransaction[],
  });
  const [editLaunchFilteredTypes, setEditLaunchFilteredTypes] = useState<any[]>([]);
  const [editInstallmentModalOpen, setEditInstallmentModalOpen] = useState(false);
  const [calculatedEditStartDate, setCalculatedEditStartDate] = useState<Date | null>(null);
  const [editPaymentDay, setEditPaymentDay] = useState<number | null>(null);
  const [deleteInfo, setDeleteInfo] = useState<{ id: string, groupId: string | null, description: string } | null>(null);

  const colorOptions = [
    "#3b82f6", "#ef4444", "#22c55e", "#a855f7", "#14b8a6", "#f59e0b", "#ec4899", "#06b6d4",
  ];

  const loadTransactions = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("scheduled_transactions")
      .select(`
        *,
        expense_categories!inner(id, name, color, is_credit_card, payment_day, closing_days)
      `)
      .eq("user_id", user.id)
      .eq("expense_categories.is_credit_card", true)
      .order("next_execution_date", { ascending: true });

    // Busca pagamentos de faturas para identificar parciais
    const { data: paymentsData } = await supabase
        .from('transactions')
        .select('id, amount, expense_category_id, paid_items_details')
        .eq('user_id', user.id)
        .eq('type', 'expense')
        .ilike('description', '%pagamento fatura%');

    if (data) {
      const validTransactions = (data as any).filter((t: CreditCardScheduledTransaction) => t.amount > 0.01);
      setTransactions(validTransactions);
    }
    if (paymentsData) {
        setPayments(paymentsData);
    }
    setLoading(false);
  };

  const loadConfigData = async () => {
    if (!user) return;
    const [catRes, typeRes, peopleRes] = await Promise.all([
      supabase.from("expense_categories").select("*").eq("user_id", user.id).order("name", { ascending: true }),
      supabase.from("expense_types").select("*").eq("user_id", user.id),
      supabase.from("people").select("*").eq("user_id", user.id),
    ]);
    if (catRes.data) setExpenseCategories(catRes.data);
    if (typeRes.data) setExpenseTypes(typeRes.data);
    if (peopleRes.data) setPeople(peopleRes.data);
  };

  useEffect(() => {
    loadTransactions();
    loadConfigData();
  }, [user]);

  useEffect(() => {
    if (editLaunchData.categoryId) {
      setEditLaunchFilteredTypes(expenseTypes.filter((t) => t.category_id === editLaunchData.categoryId));
    } else {
      setEditLaunchFilteredTypes([]);
    }
  }, [editLaunchData.categoryId, expenseTypes]);

  const handleNewLaunchClick = () => {
    const creditCardCategories = expenseCategories.filter((c) => c.is_credit_card);
    
    if (creditCardCategories.length === 0) {
      setMissingCreditCardAlert("category");
      return;
    }

    const creditCardCategoryIds = creditCardCategories.map(c => c.id);
    const hasCreditCardType = expenseTypes.some(t => creditCardCategoryIds.includes(t.category_id));
    
    if (!hasCreditCardType) {
      setMissingCreditCardAlert("type");
      return;
    }

    setIsCreditCardDialogOpen(true);
  };

  const handleEditCardClick = (card: any) => {
    setEditCardData({
      name: card.name,
      payment_day: card.payment_day?.toString() || "",
      closing_days: card.closing_days?.toString() || "",
      color: card.color
    });
    setEditingCard(card);
  };

  const handleUpdateCard = async () => {
    if (!editingCard || !user) return;
    
    executeAction({
      loadingText: "ATUALIZANDO CARTÃO...",
      action: async () => {
        const { error } = await supabase
          .from("expense_categories")
          .update({
            name: editCardData.name,
            payment_day: parseInt(editCardData.payment_day) || null,
            closing_days: parseInt(editCardData.closing_days) || null,
            color: editCardData.color
          })
          .eq("id", editingCard.id);

        if (error) throw error;
      },
      onSuccess: () => {
        setEditingCard(null);
        loadConfigData();
      },
      successMessage: "Cartão atualizado com sucesso!",
      errorMessage: "Erro ao atualizar cartão."
    });
  };

  const handleArchiveCard = async () => {
    if (!editingCard || !user) return;

    executeAction({
      loadingText: "ARQUIVANDO CARTÃO...",
      action: async () => {
        const { error } = await supabase
          .from("expense_categories")
          .update({ is_archived: true })
          .eq("id", editingCard.id);

        if (error) throw error;
      },
      onSuccess: () => {
        setEditingCard(null);
        loadConfigData();
      },
      successMessage: "Cartão arquivado com sucesso!",
      errorMessage: "Erro ao arquivar cartão."
    });
  };

  const handleDeleteCard = async () => {
    if (!cardToDelete || !user) return;

    const cardId = cardToDelete.id;
    setCardToDelete(null);

    executeAction({
      loadingText: "EXCLUINDO CARTÃO...",
      action: async () => {
        // Verificação de segurança: checar se existem lançamentos ou histórico
        const { count: scheduledCount } = await supabase
          .from("scheduled_transactions")
          .select("id", { count: "exact", head: true })
          .eq("expense_category_id", cardId);

        const { count: transactionCount } = await supabase
          .from("transactions")
          .select("id", { count: "exact", head: true })
          .eq("expense_category_id", cardId);

        if ((scheduledCount || 0) > 0 || (transactionCount || 0) > 0) {
          throw new Error("Este cartão possui lançamentos ou histórico. Recomendamos arquivá-lo.");
        }

        const { error } = await supabase
          .from("expense_categories")
          .delete()
          .eq("id", cardId);

        if (error) throw error;
      },
      onSuccess: () => {
        loadConfigData();
      },
      successMessage: "Cartão excluído com sucesso!",
      errorMessage: "Este cartão possui lançamentos ou histórico. Recomendamos arquivá-lo."
    });
  };

  const handleViewHistory = async (card: any) => {
    setHistoryCard(card);
    setLoadingHistory(true);
    const { data } = await supabase
      .from("transactions")
      .select("*")
      .eq("expense_category_id", card.id)
      .order("date", { ascending: false });
    
    if (data) {
      const validHistory = data.filter((t: any) => t.amount !== 0);
      setHistoryTransactions(validHistory);
    }
    setLoadingHistory(false);
  };

  const historyGroups = useMemo(() => {
    if (!historyTransactions.length) return [];
    const groups: Record<string, { date: string; total: number; count: number; items: any[] }> = {};
    
    historyTransactions.forEach(t => {
      const date = t.date.substring(0, 7); // YYYY-MM
      if (!groups[date]) {
        groups[date] = { date, total: 0, count: 0, items: [] };
      }
      groups[date].total += Number(t.amount);
      groups[date].count += 1;
      groups[date].items.push(t);
    });

    return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
  }, [historyTransactions]);

  const handleEditLaunchClick = (purchase: any) => {
    const firstItem = purchase.items[0];
    const cleanDesc = purchase.description.replace(/\s*\(\d+\/\d+\)$/, "");

    const paidCount = purchase.items.filter((i: any) => !i.is_active && i.installment_number).length;
    const totalInst = purchase.totalInstallments || 1;
    const remainingInst = Math.max(1, totalInst - paidCount);

    setEditLaunchData({
      groupId: purchase.id,
      description: cleanDesc,
      amount: (purchase.remainingValue).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
      date: purchase.startDate || format(new Date(), "yyyy-MM-dd"),
      categoryId: firstItem.expense_category_id || "",
      typeId: firstItem.expense_type_id || "",
      personId: firstItem.person_id || "",
      installmentsCount: remainingInst,
      items: purchase.items,
    });
    setEditLaunchModalOpen(true);
  };

  const handleEditLaunchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLaunchData.amount || !editLaunchData.date || !editLaunchData.categoryId || !editLaunchData.typeId) {
      toast.error("Preencha os campos obrigatórios");
      return;
    }

    const category = expenseCategories.find((c) => c.id === editLaunchData.categoryId);
    if (!category) return; // Should not happen

    const purchaseDate = new Date(editLaunchData.date + "T12:00:00");
    const { firstInstallmentDate: firstInstallmentBaseDate, paymentDay } = calculateFirstInstallmentDate(
      purchaseDate,
      category
    );

    setEditPaymentDay(paymentDay);
    setCalculatedEditStartDate(firstInstallmentBaseDate);
    setEditInstallmentModalOpen(true);
  };

  const confirmEditLaunch = async (installments: InstallmentItem[]) => {
    setEditInstallmentModalOpen(false);

    executeAction({
      loadingText: "SALVANDO LANÇAMENTO...",
      action: async () => {
        const paidItems = editLaunchData.items.filter((i) => !i.is_active && i.installment_number);
        const paidCount = paidItems.length;
        const totalInstallments = paidCount + installments.length;

        const firstItem = editLaunchData.items[0];
        const originalGroupId = firstItem?.transaction_group_id;
        const groupIdToUse = originalGroupId || crypto.randomUUID();

        if (originalGroupId) {
          await supabase.from("scheduled_transactions").delete().eq("transaction_group_id", originalGroupId).eq("is_active", true);
        }

        const scheduledToInsert = installments.map((inst) => ({
          user_id: user!.id,
          type: "expense",
          amount: inst.amount,
          description: formatInstallmentDescription(editLaunchData.description, inst.number + paidCount, totalInstallments),
          start_date: editLaunchData.date,
          next_execution_date: format(inst.date, "yyyy-MM-dd"),
          frequency: "once",
          is_active: true,
          expense_category_id: editLaunchData.categoryId,
          expense_type_id: editLaunchData.typeId,
          person_id: editLaunchData.personId || null,
          occurrences: 1,
          remaining_occurrences: 1,
          transaction_group_id: groupIdToUse,
          installment_number: inst.number + paidCount,
          total_installments: totalInstallments,
        }));

        if (scheduledToInsert.length > 0) {
          const { error: schError } = await supabase.from("scheduled_transactions").insert(scheduledToInsert);
          if (schError) throw schError;
        }

        if (originalGroupId && paidCount > 0) {
          await supabase.from("scheduled_transactions").update({ total_installments: totalInstallments }).eq("transaction_group_id", originalGroupId).eq("is_active", false);
        }
      },
      onSuccess: () => {
        setEditLaunchModalOpen(false);
        loadTransactions();
      },
      successMessage: "Lançamento atualizado com sucesso!",
      errorMessage: "Erro ao atualizar lançamento."
    });
  };

  const confirmDelete = async () => {
    if (!deleteInfo) return;
    
    const groupId = deleteInfo.groupId;
    setDeleteInfo(null);

    executeAction({
      loadingText: "EXCLUINDO...",
      action: async () => {
        const { error } = await supabase.from("scheduled_transactions").delete().eq("transaction_group_id", groupId);
        if (error) throw error;
      },
      onSuccess: () => { loadTransactions(); },
      successMessage: "Compra excluída com sucesso!",
      errorMessage: "Erro ao excluir compra."
    });
  };

  const handleSaveNewCard = async () => {
    if (!isQuickConfigValid()) {
      toast.error("Preencha os campos obrigatórios corretamente");
      return;
    }
    executeAction({
      loadingText: "SALVANDO CARTÃO...",
      action: async () => {
        const minDelay = new Promise(resolve => setTimeout(resolve, 1500));
        await Promise.all([saveCard(), minDelay]);
      },
      onSuccess: () => {
        setMissingCreditCardAlert(null);
        setShowAddCardForm(false);
        resetForm();
        loadConfigData();
      },
      successMessage: "Cartão configurado!",
      errorMessage: "Erro ao configurar cartão.",
    });
  };

  const handlePayInvoiceClick = (invoice: any, card: any) => {
    const dueDate = invoice.transactions[0]?.next_execution_date;
    if (!dueDate) {
        toast.error("Não foi possível determinar a data de vencimento da fatura.");
        return;
    }

    const billGroupForPayment: Omit<InvoicePaymentData, 'totalPaid'> = {
      id: `${card.id}-${format(parseISO(dueDate), "yyyy-MM")}`,
      categoryName: card.name,
      categoryId: card.id,
      amount: invoice.total,
      dueDate: dueDate,
      items: invoice.transactions,
    };

    const totalPaid = invoice.partialPaid || 0;

    setGroupPaymentData({ ...billGroupForPayment, totalPaid });
    setGroupPaymentOpen(true);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  };

  const creditCards = useMemo(() => expenseCategories.filter((c) => c.is_credit_card && !c.is_archived), [expenseCategories]);

 useEffect(() => {
    if (creditCards.length > 0) {
      const isValidParam = cardIdParam && creditCards.some(c => c.id === cardIdParam);
      
      if (isValidParam) {
        // Se o parâmetro da URL é válido, ele tem prioridade.
        setSelectedCardId(cardIdParam);
      } else if (!selectedCardId) {
        // Se não há parâmetro e nenhum card está selecionado, seleciona o primeiro.
        setSelectedCardId(creditCards[0].id);
      }
    }
  }, [creditCards, cardIdParam]);

  const invoices = useMemo(() => {
    if (!selectedCardId || selectedCardId === "all") return [];
    const rawInvoices = getInvoices(selectedCardId);

    // Mapeia para a estrutura que o componente espera (com 'transactions' em vez de 'items')
    return rawInvoices.map(inv => ({
      ...inv,
      transactions: inv.items as CreditCardScheduledTransaction[]
    }));
  }, [selectedCardId, getInvoices]);

  const filteredLaunches = useMemo(() => {
    if (!selectedCardId) return [];
    return transactions.filter(t => t.expense_categories.id === selectedCardId);
  }, [transactions, selectedCardId]);

  const purchaseGroups = useMemo(() => {
    if (filteredLaunches.length === 0) return [];
    
    const grouped = groupCreditCardTransactions(filteredLaunches);

    return grouped
    .filter(purchase => purchase.remainingValue > 0.01)
    .sort((a,b) => new Date(b.startDate!).getTime() - new Date(a.startDate!).getTime());
  }, [filteredLaunches]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cartões de Crédito</h1>
          <p className="text-muted-foreground">Visualize e gerencie seus lançamentos futuros.</p>
        </div>
        <Button 
          id="btn-new-launch"
          onClick={handleNewLaunchClick}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
        >
          <PlusCircle className="mr-2 h-4 w-4" /> Novo Lançamento
        </Button>
      </div>

      <Tabs id="credit-cards-main-tabs" value={activeTab} onValueChange={(value) => {
        setActiveTab(value);
        if (value !== "cards") {
          setShowAddCardForm(false);
        }
        const newSearchParams = new URLSearchParams(searchParams);
        newSearchParams.set("tab", value);
        if (value !== "cards" || !showAddCardForm) newSearchParams.delete("add");
        setSearchParams(newSearchParams, { replace: true });
      }} className="w-full">
        <TabsList className="grid w-full grid-cols-3 sm:w-[600px] mb-4">
          <TabsTrigger id="tab-invoices" value="invoices">Faturas</TabsTrigger>
          <TabsTrigger id="tab-launches" value="launches">Lançamentos</TabsTrigger>
          <TabsTrigger id="tab-cards" value="cards">Meus Cartões</TabsTrigger>
        </TabsList>

        <TabsContent value="launches">
          <Card className="border-none shadow-none sm:border sm:shadow-sm bg-transparent sm:bg-card">
            <Tabs value={selectedCardId} onValueChange={setSelectedCardId}>
              <CardHeader className="px-0 sm:px-6 pt-0 sm:pt-6 space-y-4">
                <CardTitle className="text-lg flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-primary" /> Lançamentos por Cartão
                </CardTitle>
                {creditCards.length > 0 && (
                  <TabsList className={cn(
                    "w-full justify-start h-auto bg-transparent",
                    creditCards.length > 2 ? "flex-wrap gap-1.5 p-1" : "flex-nowrap overflow-x-auto gap-2 p-0"
                  )}>
                    {creditCards.map((card) => (
                      <TabsTrigger
                        key={card.id}
                        value={card.id}
                        className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary border border-transparent data-[state=active]:border-primary/20 rounded-full whitespace-nowrap px-4 py-2"
                      > 
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: card.color }} />
                          {card.name}
                        </div>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                )}
              </CardHeader>
              <CardContent className="px-0 sm:px-6">
                {creditCards.map((card) => (
                  <TabsContent key={card.id} value={card.id} className="mt-0">
                    {purchaseGroups.length === 0 ? (
                      <div className="flex h-32 items-center justify-center text-muted-foreground text-sm border-2 border-dashed rounded-lg">
                        Nenhum lançamento encontrado para este cartão.
                      </div>
                    ) : (
                      <Accordion type="multiple" className="space-y-3">
                        {purchaseGroups.map((purchase) => (
                          <AccordionItem
                            value={purchase.id}
                            key={purchase.id}
                            className="border rounded-lg hover:bg-muted/30 data-[state=open]:bg-muted/30"
                            style={{ borderLeft: `4px solid ${purchase.items[0]?.expense_categories.color}` }}
                          >
                            <div className="p-3">
                              <AccordionTrigger className="flex justify-between items-start w-full p-0 hover:no-underline">
                                <div className="flex flex-col min-w-0 pr-2 text-left">
                                  <span className="font-semibold text-sm truncate">
                                    {purchase.description.replace(/\s*\(\d+\/\d+\)$/, "")}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {purchase.startDate ? `Compra: ${format(new Date(purchase.startDate), "dd/MM/yyyy")}` : "S/ Data"}
                                  </span>
                                </div>
                                <div className="text-right shrink-0 pl-2">
                                  <span className="font-bold text-sm block">
                                    {formatCurrency(purchase.remainingValue)}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground block">
                                    {purchase.totalInstallments ? `${purchase.totalInstallments}x` : "Recorrente"}
                                    {' '}(Total: {formatCurrency(purchase.totalValue)})
                                  </span>
                                </div>
                              </AccordionTrigger>
                              <div className="flex justify-between items-center pt-2 border-t border-dashed mt-2">
                                <span className="text-xs font-medium">
                                  {purchase.totalInstallments && purchase.currentInstallment
                                    ? `Parcela ${purchase.currentInstallment}/${purchase.totalInstallments}`
                                    : "Parcela"}
                                  : {formatCurrency(purchase.installmentAmount)}
                                </span>
                                <div className="flex gap-1">
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => {
                                    e.stopPropagation();
                                    handleEditLaunchClick(purchase);
                                  }}>
                                    <Edit className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteInfo({ id: purchase.items[0]?.id, groupId: purchase.id, description: purchase.description });
                                  }}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                            <AccordionContent className="p-3 pt-0 border-t bg-muted/30">
                              <div className="space-y-1 pt-2">
                                <h4 className="text-xs font-semibold text-muted-foreground mb-1">Parcelas</h4>
                                {purchase.items.sort((a, b) => (a.installment_number || 0) - (b.installment_number || 0)).map(inst => {
                                  const card = inst.expense_categories;
                                  const paymentDay = card.payment_day;
                                  let originalDueDate: Date | null = null;
                                  let adjustedDueDate: Date | null = null;
                                  let isAdjusted = false;

                                  if (inst.next_execution_date && paymentDay) {
                                    adjustedDueDate = parseISO(inst.next_execution_date);
                                    let tempOriginal = setDate(adjustedDueDate, paymentDay);
                                    if (isAfter(tempOriginal, adjustedDueDate)) {
                                      originalDueDate = setDate(subMonths(adjustedDueDate, 1), paymentDay);
                                    } else {
                                      originalDueDate = tempOriginal;
                                    }
                                    isAdjusted = !isSameDay(originalDueDate, adjustedDueDate);
                                  }

                                  return (
                                    <div key={inst.id} className={cn("flex justify-between items-center text-xs p-1.5 rounded", inst.is_active ? "bg-transparent" : "bg-green-50 dark:bg-green-900/20 text-muted-foreground line-through")}>
                                      <span className="font-medium">Parcela {inst.installment_number}</span>
                                      <div className="flex items-center gap-2">
                                        {isAdjusted && originalDueDate && adjustedDueDate ? (
                                          <div className="flex items-center gap-1 text-muted-foreground" title={`Vencimento original: ${format(originalDueDate, 'dd/MM/yy')}`}>
                                            <span className="line-through">{format(originalDueDate, 'dd/MM')}</span>
                                            <ArrowRight className="h-3 w-3 text-primary" />
                                            <span className="font-semibold text-foreground">{format(adjustedDueDate, 'dd/MM/yy')}</span>
                                          </div>
                                        ) : (<span className="text-muted-foreground">{inst.next_execution_date ? format(parseISO(inst.next_execution_date), 'dd/MM/yy') : 'Paga'}</span>)}
                                        <span className="font-bold w-20 text-right">{formatCurrency(inst.amount)}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    )}
                  </TabsContent>
                ))}
              </CardContent>
            </Tabs>
          </Card>
        </TabsContent>

        <TabsContent value="invoices">
          <Card className="border-none shadow-none sm:border sm:shadow-sm bg-transparent sm:bg-card">
            <Tabs value={selectedCardId} onValueChange={setSelectedCardId}>
              <CardHeader className="px-0 sm:px-6 pt-0 sm:pt-6 space-y-4">
                <CardTitle className="text-lg flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" /> Faturas Estimadas
                </CardTitle>
                {creditCards.length > 0 && (
                  <TabsList className={cn(
                    "w-full justify-start h-auto bg-transparent",
                    creditCards.length > 2 ? "flex-wrap gap-1.5 p-1" : "flex-nowrap overflow-x-auto gap-2 p-0"
                  )}>
                    {creditCards.map((card) => (
                      <TabsTrigger
                        key={card.id}
                        value={card.id}
                        className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary border border-transparent data-[state=active]:border-primary/20 rounded-full whitespace-nowrap px-4 py-2"
                      > <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: card.color }} />
                          {card.name}
                        </div>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                )}
              </CardHeader>
              <CardContent className="px-0 sm:px-6">
                {creditCards.map((card) => (
                  <TabsContent key={card.id} value={card.id} className="mt-0">
                    {invoices.length === 0 ? (
                      <div className="flex h-32 items-center justify-center text-muted-foreground text-sm border-2 border-dashed rounded-lg">
                        Nenhuma fatura futura encontrada para este cartão.
                      </div>
                    ) : (
                      <Accordion type="single" collapsible className="w-full space-y-2">
                        {invoices.map((invoice, idx) => (
                          <AccordionItem
                            value={`invoice-${idx}`}
                            key={idx}
                            className="border rounded-lg overflow-hidden transition-all hover:brightness-95 dark:hover:brightness-110"
                            style={{ backgroundColor: `${card.color}1A`, borderColor: `${card.color}33` }}
                          >
                            <AccordionTrigger className="flex items-center justify-between p-4 hover:no-underline">
                              <div className="flex flex-col text-left">
                                <span className="font-bold capitalize text-base">
                                  {format(invoice.date, "MMMM yyyy", { locale: ptBR })}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {invoice.count} lançamentos previstos
                                </span>
                              </div>
                              <div className="flex items-center gap-3 mr-2">
                                <div className="text-right mr-2">
                                  <span className="font-bold text-base block shrink-0">{formatCurrency(invoice.total)}</span>
                                  {invoice.partialPaid > 0 && invoice.partialPaid < invoice.total && (
                                    <span className="text-[10px] text-green-600 font-medium block">
                                      Pago parc.: {formatCurrency(invoice.partialPaid)}
                                    </span>
                                  )}
                                </div>
                                {(() => {
                                  const isPaid = invoice.isPaid;
                                  return (
                                    <Button
                                      asChild
                                      size="sm"
                                      variant="outline"
                                      className={cn(
                                        "h-8 px-3 text-xs cursor-pointer",
                                        isPaid 
                                          ? "border-green-200 bg-green-50 text-green-700 hover:bg-green-100 dark:border-green-800 dark:bg-green-950/30 dark:text-green-400 dark:hover:bg-green-900/50 opacity-50 cursor-not-allowed"
                                          : "bg-green-600 hover:bg-green-700 text-white border-transparent hover:text-white"
                                      )}
                                    >
                                      <div
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (!isPaid) {
                                            handlePayInvoiceClick(invoice, card);
                                          }
                                        }}
                                      >
                                        {isPaid ? (
                                          <Check className="h-3.5 w-3.5 sm:mr-1.5" />
                                        ) : (
                                          <CheckCircle className="h-3.5 w-3.5 sm:mr-1.5" />
                                        )}
                                        <span className="hidden sm:inline">{isPaid ? "Pago" : "Pagar Fatura"}</span>
                                      </div>
                                    </Button>
                                  );
                                })()}
                              </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-0 border-t border-black/5 dark:border-white/5 bg-black/5 dark:bg-white/5">
                              <div className="p-4 space-y-2">
                                {invoice.transactions.map((t) => (
                                  <div
                                    key={t.id}
                                    className="flex items-center justify-between text-sm p-3 bg-background rounded-lg shadow-sm border border-border/50"
                                    style={{ borderLeft: `4px solid ${t.expense_categories.color}` }}
                                  >
                                    <div className="flex-1 min-w-0">
                                      <p className="truncate font-medium">{t.description || "Lançamento"}</p>
                                      {t.total_installments && t.total_installments > 1 && (
                                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                          <Layers className="h-3 w-3" />
                                          Parcela {t.installment_number}/{t.total_installments}
                                        </p>
                                      )}
                                    </div>
                                    <span className="font-semibold whitespace-nowrap pl-4">{formatCurrency(t.amount)}</span>
                                  </div>
                                ))}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    )}
                  </TabsContent>
                ))}
              </CardContent>
            </Tabs>
          </Card>
        </TabsContent>
        <TabsContent value="cards">
          <Card className="border-none shadow-none sm:border sm:shadow-sm bg-transparent sm:bg-card">
            <CardHeader className="px-0 sm:px-6 pt-0 sm:pt-6 flex flex-row items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-primary" /> Cartões Configurados
              </CardTitle>
              {!showAddCardForm && (
                <Button onClick={() => setShowAddCardForm(true)} size="sm">
                  <PlusCircle className="mr-2 h-4 w-4" /> Adicionar
                </Button>
              )}
            </CardHeader>
            <CardContent className="px-0 sm:px-6">
              {showAddCardForm ? (
                <div className="space-y-3 animate-in fade-in slide-in-from-top-2 border p-4 rounded-lg bg-muted/30">
                  <h3 className="font-semibold text-center mb-4">Novo Cartão de Crédito</h3>
                  <div className="space-y-1">
                    <Label>Nome do Cartão (Ex: Nubank, Visa) *</Label>
                    <Input
                      placeholder="Nome do cartão"
                      value={quickConfigData.name}
                      onChange={(e) => setQuickConfigData({ ...quickConfigData, name: e.target.value })}
                      onBlur={() => handleBlur('name')}
                      className={cn(touchedFields.name && quickConfigData.name.trim() === "" && "border-destructive")}
                    />
                    {touchedFields.name && quickConfigData.name.trim() === "" && (
                      <p className="text-[10px] text-destructive animate-in fade-in">O nome é obrigatório</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label>Primeira Categoria de Despesa</Label>
                    <Input
                      placeholder="Ex: Compras Gerais"
                      value={quickConfigData.expense_type_name}
                      onChange={(e) => setQuickConfigData({ ...quickConfigData, expense_type_name: e.target.value })}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Para incluir novas categorias, vá em <span className="font-bold">Configurações &gt; Tipos de Despesa</span>.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Dia Vencimento *</Label>
                      <Input
                        type="number"
                        value={quickConfigData.payment_day}
                        onChange={(e) => setQuickConfigData({ ...quickConfigData, payment_day: e.target.value })}
                        onBlur={() => handleBlur('payment_day')}
                        className={cn(touchedFields.payment_day && (parseInt(quickConfigData.payment_day) < 1 || parseInt(quickConfigData.payment_day) > 31 || isNaN(parseInt(quickConfigData.payment_day))) && "border-destructive")}
                      />
                      {touchedFields.payment_day && (parseInt(quickConfigData.payment_day) < 1 || parseInt(quickConfigData.payment_day) > 31 || isNaN(parseInt(quickConfigData.payment_day))) && (
                        <p className="text-[10px] text-destructive animate-in fade-in">Dia inválido (1-31)</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label>Dias p/ Fechamento</Label>
                      <Input
                        type="number"
                        value={quickConfigData.closing_days}
                        onChange={(e) => setQuickConfigData({ ...quickConfigData, closing_days: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Limite de Crédito (Opcional)</Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      placeholder="R$ 1.000,00"
                      value={quickConfigData.credit_limit}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "");
                        const formatted = (Number(value) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
                        setQuickConfigData({ ...quickConfigData, credit_limit: formatted });
                      }}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Será criado um orçamento com este valor para o cartão.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Cor do Cartão</Label>
                    <div className="flex flex-wrap gap-2">
                      {colorOptions.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={cn(
                            "h-6 w-6 rounded-full border-2 transition-all",
                            quickConfigData.color === color ? "border-primary scale-110" : "border-transparent"
                          )}
                          style={{ backgroundColor: color }}
                          onClick={() => setQuickConfigData({ ...quickConfigData, color })}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="ghost" onClick={() => setShowAddCardForm(false)}>Cancelar</Button>
                    <Button onClick={handleSaveNewCard} disabled={!isQuickConfigValid() || isActionLoading}>
                      {isActionLoading ? "Salvando..." : "Salvar Cartão"}
                    </Button>
                  </div>
                </div>
              ) : creditCards.length === 0 ? (
                <div className="flex h-32 items-center justify-center text-muted-foreground text-sm border-2 border-dashed rounded-lg">Nenhum cartão configurado.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
                  {creditCards.map((card) => (
                    <div
                      key={card.id}
                      className="flex flex-col justify-between rounded-lg border p-4 gap-4 transition-all hover:brightness-95 dark:hover:brightness-110"
                      style={{ backgroundColor: `${card.color}1A`, borderColor: `${card.color}33` }}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full flex items-center justify-center shadow-sm" style={{ backgroundColor: card.color }}>
                            <CreditCard className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <div className="font-bold text-lg">{card.name}</div>
                            <div className="text-xs text-muted-foreground">Cartão de Crédito</div>
                          </div>
                        </div>
                        <div className="flex gap-1 -mr-2 -mt-2">
                          <Button variant="ghost" size="icon" onClick={() => handleViewHistory(card)} title="Ver Histórico">
                            <History className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleEditCardClick(card)} title="Editar">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setCardToDelete(card)} title="Excluir">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 text-sm mt-2 pt-3 border-t border-black/5 dark:border-white/5">
                        <div>
                          <span className="text-xs text-muted-foreground block">Vencimento</span>
                          <span className="font-medium">Dia {card.payment_day}</span>
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground block">Fechamento</span>
                          <span className="font-medium">{card.closing_days ? `${card.closing_days} dias antes` : 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <CreditCardDialog open={isDialogOpen} onOpenChange={setIsCreditCardDialogOpen} onSuccess={loadTransactions} />

      <Dialog open={editLaunchModalOpen} onOpenChange={setEditLaunchModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto w-[95vw]">
          <DialogHeader>
            <DialogTitle>Editar Lançamento</DialogTitle>
            <DialogDescription>
              Ajuste os detalhes da compra. Isso irá recalcular as parcelas futuras.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditLaunchSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Valor Total Restante*</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={editLaunchData.amount}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "");
                    const formatted = (Number(value) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
                    setEditLaunchData({ ...editLaunchData, amount: formatted })
                  }}
                  placeholder="R$ 0,00"
                />
              </div>
              <div>
                <Label>Data da Compra *</Label>
                <Input
                  type="date"
                  value={editLaunchData.date}
                  onChange={(e) => setEditLaunchData({ ...editLaunchData, date: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Cartão *</Label>
                <Select
                  value={editLaunchData.categoryId}
                  onValueChange={(val) => setEditLaunchData({ ...editLaunchData, categoryId: val, typeId: "" })}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {creditCards.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                          {c.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Tipo de Despesa *</Label>
                <Select
                  value={editLaunchData.typeId}
                  onValueChange={(val) => setEditLaunchData({ ...editLaunchData, typeId: val })}
                  disabled={!editLaunchData.categoryId}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {editLaunchFilteredTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label>Responsável (Opcional)</Label>
              <Select
                value={editLaunchData.personId}
                onValueChange={(val) => setEditLaunchData({ ...editLaunchData, personId: val })}
              >
                <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                <SelectContent>
                  {people.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Descrição</Label>
              <Textarea value={editLaunchData.description} onChange={(e) => setEditLaunchData({ ...editLaunchData, description: e.target.value })} rows={1} className="h-10 min-h-[40px] resize-none" />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 sm:gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setEditLaunchModalOpen(false)}>Cancelar</Button>
              <Button type="submit">Continuar para Parcelamento</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <InstallmentModal
        isOpen={editInstallmentModalOpen}
        onOpenChange={setEditInstallmentModalOpen}
        totalAmount={parseFloat(editLaunchData.amount.replace(/[^\d,]/g, "").replace(",", ".") || "0")}
        baseDate={calculatedEditStartDate || new Date()}
        onConfirm={confirmEditLaunch}
        paymentDay={editPaymentDay}
        initialCount={editLaunchData.installmentsCount}
      />

      <ConfirmationDialog
        isOpen={!!deleteInfo}
        onOpenChange={(open) => !open && setDeleteInfo(null)}
        title="Excluir Lançamento?"
        description={
          <span>
            Tem certeza que deseja excluir a compra <strong>{deleteInfo?.description}</strong>? 
            Isso removerá <strong>todas</strong> as parcelas (pagas e futuras) deste lançamento.
          </span>
        }
        onConfirm={confirmDelete}
        confirmText="Sim, excluir compra"
        variant="destructive"
      />

      <Dialog open={!!editingCard} onOpenChange={(open) => !open && setEditingCard(null)}>
        <DialogContent className="w-[95vw] max-w-md rounded-lg">
          <DialogHeader>
            <DialogTitle>Editar Cartão</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome do Cartão</Label>
              <Input 
                value={editCardData.name} 
                onChange={(e) => setEditCardData({...editCardData, name: e.target.value})}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Dia Vencimento</Label>
                <Input 
                  type="number" 
                  value={editCardData.payment_day} 
                  onChange={(e) => setEditCardData({...editCardData, payment_day: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <Label>Dias p/ Fechamento</Label>
                <Input 
                  type="number" 
                  value={editCardData.closing_days} 
                  onChange={(e) => setEditCardData({...editCardData, closing_days: e.target.value})}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Cor</Label>
              <div className="flex flex-wrap gap-2">
                {colorOptions.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={cn(
                      "h-6 w-6 rounded-full border-2 transition-all",
                      editCardData.color === color ? "border-primary scale-110" : "border-transparent"
                    )}
                    style={{ backgroundColor: color }}
                    onClick={() => setEditCardData({ ...editCardData, color })}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter className="sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              onClick={handleArchiveCard}
            >
              <Archive className="mr-2 h-4 w-4" />
              Arquivar
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditingCard(null)}>Cancelar</Button>
              <Button onClick={handleUpdateCard}>Salvar</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyCard} onOpenChange={(open) => !open && setHistoryCard(null)}>
        <DialogContent className="w-[95vw] max-w-md rounded-lg">
          <DialogHeader>
            <DialogTitle>Histórico - {historyCard?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            {loadingHistory ? (
              <div className="flex justify-center py-4"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
            ) : historyGroups.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">Nenhum histórico encontrado.</p>
            ) : (
              <Accordion type="single" collapsible className="w-full space-y-2">
                {historyGroups.map((group) => (
                  <AccordionItem value={group.date} key={group.date} className="border rounded-lg overflow-hidden">
                    <AccordionTrigger className="flex items-center justify-between p-3 hover:no-underline [&[data-state=open]>div>svg]:rotate-180">
                      <div className="flex flex-col text-left">
                        <p className="font-bold capitalize text-sm">{format(parseISO(group.date + "-01"), "MMMM yyyy", { locale: ptBR })}</p>
                        <p className="text-xs text-muted-foreground font-normal">{group.count} lançamentos pagos</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm">{formatCurrency(group.total)}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="p-0 bg-muted/30 border-t">
                      <div className="divide-y">
                        {group.items.map((item: any) => (
                          <div key={item.id} className="flex justify-between items-start text-sm p-3 hover:bg-background/50 transition-colors">
                            <div className="flex flex-col gap-0.5 pr-2">
                              <span className="font-medium leading-tight">{item.description || "Sem descrição"}</span>
                              <span className="text-[10px] text-muted-foreground">{format(parseISO(item.date), "dd/MM/yyyy")}</span>
                            </div>
                            <span className="font-medium whitespace-nowrap">{formatCurrency(item.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        isOpen={!!cardToDelete}
        onOpenChange={(open) => !open && setCardToDelete(null)}
        title={`Excluir cartão ${cardToDelete?.name}?`}
        description="Esta ação excluirá permanentemente o cartão. Se houver lançamentos associados, a exclusão pode falhar."
        onConfirm={handleDeleteCard}
        confirmText="Excluir"
        variant="destructive"
      />

      <OnboardingAlert
        isOpen={!!missingCreditCardAlert}
        onOpenChange={(open) => {
          if (!open) {
            setMissingCreditCardAlert(null);
          }
        }}
        title={missingCreditCardAlert === 'category' ? "Configure seu Cartão de Crédito" : "Cadastre um Tipo de Despesa para o Cartão"}
        actionText={missingCreditCardAlert === 'category' ? "Configurar Agora" : "Ir para Configurações"}
        onAction={() => {
          if (missingCreditCardAlert === 'category') {
            setActiveTab('cards');
            setShowAddCardForm(true);
            setMissingCreditCardAlert(null);
          } else {
            setMissingCreditCardAlert(null);
            navigate(`/settings?tab=expense-types`);
          }
        }}
      >
        {missingCreditCardAlert === 'category' ? (
          <p>Para registrar gastos no cartão, é necessário configurar uma categoria específica. Clique no botão abaixo para adicionar seu primeiro cartão.</p>
        ) : (
          <>
            <p>Você já tem um cartão configurado, mas precisa criar pelo menos um <strong>Tipo de Despesa</strong> para ele.</p>
            <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md mt-3">
              <li>Vá para <strong>Configurações</strong>.</li>
              <li>Clique em "Adicionar" na aba <strong>Tipos de Despesa</strong>.</li>
              <li>Selecione a categoria do seu cartão e dê um nome (ex: "Compras Gerais").</li>
            </ol>
          </>
        )}
      </OnboardingAlert>

      <FinancialLoadingOverlay
        isSaving={isActionLoading}
        hasError={actionState.hasError}
        isSuccess={actionState.isSuccess}
        text={actionState.loadingText}
        successText={actionState.successText || "SUCESSO!"}
        errorText={actionState.errorText || "FALHA!"}
      />

      <InvoicePaymentModal
        isOpen={groupPaymentOpen}
        onOpenChange={setGroupPaymentOpen}
        invoiceData={groupPaymentData}
        onSuccess={() => {
          loadTransactions();
          setGroupPaymentOpen(false);
        }}
      />
    </div>
  );
}
