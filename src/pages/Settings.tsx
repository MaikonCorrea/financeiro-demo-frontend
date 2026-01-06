import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label, Label as ShadcnLabel } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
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
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useFinancialAction } from "@/hooks/useFinancialAction";
import { OnboardingAlert } from "@/components/modals/OnboardingAlert";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { Plus, Pencil, Trash2, Users, TrendingUp, TrendingDown, Layers, CreditCard, CalendarClock, CalendarRange, Archive, ArchiveRestore, BellRing, Loader2, TriangleAlert } from "lucide-react";
import { NotificationSettings } from "@/integrations/supabase/types";
import { useNotificationSettings } from "@/hooks/useNotificationSettings";

interface Person {
  id: string;
  name: string;
}

interface IncomeCategory {
  id: string;
  name: string;
}

interface ExpenseCategory {
  id: string;
  name: string;
  color: string;
  is_credit_card: boolean;
  payment_day?: number | null;
  closing_days?: number | null;
  is_archived?: boolean;
}

interface ExpenseType {
  id: string;
  name: string;
  category_id: string;
}

const colorOptions = [
  "#3b82f6", "#ef4444", "#22c55e", "#a855f7", "#14b8a6", "#f59e0b", "#ec4899", "#06b6d4",
];

export default function Settings() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // Lógica de sincronização de abas com a URL
  const activeTab = searchParams.get("tab") || "people";

  const {
    execute,
    isLoading,
    isSuccess,
    hasError,
    loadingText,
    successText,
    errorText,
  } = useFinancialAction();

  const [people, setPeople] = useState<Person[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<IncomeCategory[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([]);
  const {
    settings: notificationSettings,
    setSettings: setNotificationSettings,
    loading: isLoadingNotifications,
    isSaving: isSavingNotifications,
    updateSettings,
  } = useNotificationSettings();
  const [initialNotificationSettings, setInitialNotificationSettings] = useState<NotificationSettings | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);

  const notificationSettingsChanged =
    JSON.stringify(notificationSettings) !==
    JSON.stringify(initialNotificationSettings);

  useEffect(() => {
    if (notificationSettings && !initialNotificationSettings) {
      setInitialNotificationSettings(notificationSettings);
    }
  }, [notificationSettings, initialNotificationSettings]);
  const [loading, setLoading] = useState(true);

  const [personDialog, setPersonDialog] = useState(false);
  const [incomeCategoryDialog, setIncomeCategoryDialog] = useState(false);
  const [expenseCategoryDialog, setExpenseCategoryDialog] = useState(false);
  const [expenseTypeDialog, setExpenseTypeDialog] = useState(false);

  const [editingPerson, setEditingPerson] = useState<string | null>(null);
  const [showArchivedCategories, setShowArchivedCategories] = useState(false);
  const [editingIncomeCategory, setEditingIncomeCategory] = useState<string | null>(null);
  const [editingExpenseCategory, setEditingExpenseCategory] = useState<string | null>(null);
  const [editingExpenseType, setEditingExpenseType] = useState<string | null>(null);

  const [personName, setPersonName] = useState("");
  const [incomeCategoryName, setIncomeCategoryName] = useState("");

  const [expenseCategoryData, setExpenseCategoryData] = useState<{
    name: string;
    color: string;
    is_credit_card: boolean;
    payment_day: string;
    closing_days: string;
  }>({
    name: "",
    color: colorOptions[0],
    is_credit_card: false,
    payment_day: "",
    closing_days: ""
  });
  const [expenseCategoryTouched, setExpenseCategoryTouched] = useState<Record<string, boolean>>({});
  const handleExpenseCategoryBlur = (field: string) => setExpenseCategoryTouched(prev => ({ ...prev, [field]: true }));

  const [expenseTypeData, setExpenseTypeData] = useState({ name: "", category_id: "" });

  const [deleteConfirmation, setDeleteConfirmation] = useState<{ id: string, type: 'person' | 'income' | 'expense' | 'type', name: string } | null>(null);

  // Estado para o modal de orientação pós-criação do primeiro cartão
  const [showCreateExpenseTypeModal, setShowCreateExpenseTypeModal] = useState(false);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    if (!user) return;
    const [peopleResult, incomeCatResult, expenseCatResult, expenseTypesResult] = await Promise.all([
      supabase.from("people").select("*").eq("user_id", user!.id).order("name"),
      supabase.from("income_categories").select("*").eq("user_id", user!.id).order("name"),
      supabase.from("expense_categories").select("*").eq("user_id", user!.id).order("name"),
      supabase.from("expense_types").select("*").eq("user_id", user!.id).order("name"),
    ]);

    if (peopleResult.data) setPeople(peopleResult.data);
    if (incomeCatResult.data) setIncomeCategories(incomeCatResult.data);
    if (expenseCatResult.data) setExpenseCategories(expenseCatResult.data);
    if (expenseTypesResult.data) setExpenseTypes(expenseTypesResult.data);


    setLoading(false);
  };

  const checkUsage = async (id: string, type: 'person' | 'income' | 'expense' | 'type') => {
    const promises = [];

    if (type === 'person') {
      promises.push(supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('person_id', id));
      promises.push(supabase.from('scheduled_transactions').select('id', { count: 'exact', head: true }).eq('person_id', id));
    } else if (type === 'income') {
      promises.push(supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('income_category_id', id));
      promises.push(supabase.from('scheduled_transactions').select('id', { count: 'exact', head: true }).eq('income_category_id', id));
    } else if (type === 'expense') {
      promises.push(supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('expense_category_id', id));
      promises.push(supabase.from('scheduled_transactions').select('id', { count: 'exact', head: true }).eq('expense_category_id', id));
      promises.push(supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('expense_category_id', id));
      promises.push(supabase.from('expense_types').select('id', { count: 'exact', head: true }).eq('category_id', id));
    } else if (type === 'type') {
      promises.push(supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('expense_type_id', id));
      promises.push(supabase.from('scheduled_transactions').select('id', { count: 'exact', head: true }).eq('expense_type_id', id));
    }

    const results = await Promise.all(promises);
    return results.some(res => (res.count || 0) > 0);
  };

  const handleDeleteRequest = async (id: string, name: string, type: 'person' | 'income' | 'expense' | 'type') => {
    const isUsed = await checkUsage(id, type);

    if (isUsed) {
      toast.error("Não é possível excluir", {
        description: `O item "${name}" já está sendo usado em transações, agendamentos ou orçamentos.`
      });
      return;
    }

    setDeleteConfirmation({ id, type, name });
  };

  const handleToggleArchive = async (categoryId: string, currentStatus: boolean) => {
    execute({
      loadingText: currentStatus ? "RESTAURANDO..." : "ARQUIVANDO...",
      action: async () => {
        const { error } = await supabase
          .from("expense_categories")
          .update({ is_archived: !currentStatus })
          .eq("id", categoryId);
        if (error) throw error;
      },
      onSuccess: () => {
        loadData();
      },
      successMessage: `Cartão ${currentStatus ? 'restaurado' : 'arquivado'}!`,
      errorMessage: "Erro ao atualizar o status do cartão."
    });
  };

  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    const { id, type } = deleteConfirmation;

    let table = "";
    if (type === 'person') table = "people";
    else if (type === 'income') table = "income_categories";
    else if (type === 'expense') table = "expense_categories";
    else if (type === 'type') table = "expense_types";

    if (!table) return;
    const finalTable = table;

    setDeleteConfirmation(null);

    execute({
      loadingText: "EXCLUINDO ITEM...",
      action: async () => {
        const { error } = await supabase.from(finalTable).delete().eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        loadData();
      },
      successMessage: "Item excluído com sucesso!",
      errorMessage: "Erro ao excluir item."
    });
  };

  const handlePersonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    const payload = { name: personName, user_id: user!.id };

    execute({
      loadingText: editingPerson ? "ATUALIZANDO..." : "ADICIONANDO...",
      action: async () => {
        const { error } = editingPerson
          ? await supabase.from("people").update({ name: personName }).eq("id", editingPerson)
          : await supabase.from("people").insert([payload]);
        if (error) throw error;
      },
      onSuccess: () => {
        setPersonDialog(false); setEditingPerson(null); setPersonName(""); loadData();
      },      
      errorMessage: "Erro ao salvar pessoa."
    });
  };

  const handleNotificationSettingsSave = async () => {
    if (!user || !notificationSettings || !setNotificationSettings) return;

    let settingsToSave = { ...notificationSettings };

    // Solicitar permissão de notificação se estiver sendo ativada
    if (settingsToSave.push_enabled && Notification.permission !== "granted") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.warning("Permissão de notificação negada.", {
          description: "Você não receberá alertas no seu dispositivo.",
        });
        settingsToSave = { ...settingsToSave, push_enabled: false };
        // Atualiza o estado local do formulário antes de salvar
        setNotificationSettings(settingsToSave);
      }
    }

    if (settingsToSave.push_enabled && Notification.permission === "granted") {
      try {
        if ("serviceWorker" in navigator) {
          const registration = await navigator.serviceWorker.ready;
          const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;

          if (vapidPublicKey) {
            const subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: vapidPublicKey,
            });

            const { error: insertError } = await supabase.from("push_subscriptions").insert({
              user_id: user.id,
              subscription: subscription.toJSON(),
            });

            if (insertError) throw insertError;
          } else {
            console.warn("VITE_VAPID_PUBLIC_KEY não encontrada.");
            toast.error("Chave VAPID não configurada no arquivo .env");
          }
        }
      } catch (error: any) {
        console.error("Erro ao registrar Push:", error);
        toast.error("Erro ao registrar notificação: " + (error.message || "Erro desconhecido"));
      }
    }

    const { success } = await updateSettings(settingsToSave);
    if (success) {
      toast.success("Configurações de notificação salvas!");
      setInitialNotificationSettings(settingsToSave);
    }
  }

  const handleTestNotification = async () => {
    if (!notificationSettings?.push_enabled) {
      toast.info("As notificações Push estão desativadas.");
      return;
    }

    setIsSendingTest(true);
    toast.loading("Enviando notificação de teste...");

    const { error } = await supabase.functions.invoke('send-test-notification');

    toast.dismiss();
    setIsSendingTest(false);

    if (error) {
      if (error.context?.status === 404) {
        toast.error("Erro ao enviar teste", {
          description: "Nenhuma inscrição de notificação encontrada. Tente reativar as notificações para se inscrever novamente."
        });
      } else {
        toast.error("Erro ao enviar teste", {
          description: error.message
        });
      }
    } else {
      toast.success("Notificação de teste enviada!", {
        description: "Você deve recebê-la em seu dispositivo em breve."
      });
    }
  };

  const handleIncomeCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incomeCategoryName.trim()) return;

    execute({
      loadingText: editingIncomeCategory ? "ATUALIZANDO..." : "ADICIONANDO...",
      action: async () => {
        const payload = { name: incomeCategoryName, user_id: user!.id };
        const { error } = editingIncomeCategory
          ? await supabase.from("income_categories").update({ name: incomeCategoryName }).eq("id", editingIncomeCategory)
          : await supabase.from("income_categories").insert([payload]);
        if (error) throw error;
      },
      onSuccess: () => {
        setIncomeCategoryDialog(false); setEditingIncomeCategory(null); setIncomeCategoryName(""); loadData();
      },
      errorMessage: "Erro ao salvar categoria."
    });
  };

  const handleExpenseCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseCategoryData.name.trim()) {
      toast.error("O nome da categoria é obrigatório.");
      return;
    }

    let paymentDayInt: number | null = null;
    if (expenseCategoryData.is_credit_card) {
      paymentDayInt = parseInt(expenseCategoryData.payment_day);
      if (isNaN(paymentDayInt) || paymentDayInt < 1 || paymentDayInt > 31) {
        toast.error("Dia do vencimento inválido.", {
          description: "Por favor, insira um número entre 1 e 31."
        });
        return;
      }
    }

    const closingDaysInt = expenseCategoryData.is_credit_card && expenseCategoryData.closing_days
      ? parseInt(expenseCategoryData.closing_days)
      : 0;

    // Verifica se é o primeiro cartão de crédito sendo adicionado
    const isFirstCreditCard = !editingExpenseCategory &&
      expenseCategoryData.is_credit_card &&
      expenseCategories.filter(c => c.is_credit_card).length === 0;

    const payload = {
      name: expenseCategoryData.name,
      color: expenseCategoryData.color,
      is_credit_card: expenseCategoryData.is_credit_card,
      payment_day: paymentDayInt,
      closing_days: closingDaysInt,
      user_id: user!.id
    };

    execute({
      loadingText: editingExpenseCategory ? "ATUALIZANDO..." : "ADICIONANDO...",
      action: async () => {
        const { error } = editingExpenseCategory
          ? await supabase.from("expense_categories").update(payload).eq("id", editingExpenseCategory)
          : await supabase.from("expense_categories").insert([payload]);
        if (error) throw error;
      },
      onSuccess: () => {
        if (isFirstCreditCard) {
          setShowCreateExpenseTypeModal(true);
        }
        setExpenseCategoryDialog(false);
        setEditingExpenseCategory(null);
        setExpenseCategoryData({ name: "", color: colorOptions[0], is_credit_card: false, payment_day: "", closing_days: "" });
        setExpenseCategoryTouched({});
        loadData();
      },      
      errorMessage: "Erro ao salvar categoria."
    });
  };

  const handleExpenseTypeSubmit = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!expenseTypeData.name.trim() || !expenseTypeData.category_id) return;

  execute({
    loadingText: editingExpenseType ? "ATUALIZANDO..." : "ADICIONANDO...",
    action: async () => {
      const payload = { ...expenseTypeData, user_id: user!.id };

      const { error } = editingExpenseType
        ? await supabase
            .from("expense_types")
            .update(payload)
            .eq("id", editingExpenseType)
        : await supabase.from("expense_types").insert([payload]);

      if (error) throw error;
    },
    onSuccess: () => {
      const selectedCategory = expenseCategories.find(
        c => c.id === expenseTypeData.category_id
      );

      const creditCardCategories = expenseCategories.filter(c => c.is_credit_card);
      const creditCardCategoryIds = creditCardCategories.map(c => c.id);

      const existingCreditCardTypesCount = expenseTypes.filter(t =>
        creditCardCategoryIds.includes(t.category_id)
      ).length;

      const isFinalOnboardingStep =
        !editingExpenseType &&
        selectedCategory?.is_credit_card &&
        creditCardCategories.length === 1 &&
        existingCreditCardTypesCount === 0;

      // 🔥 Fluxo especial do onboarding
      if (isFinalOnboardingStep) {
        setExpenseTypeDialog(false);

        toast.info("Tudo pronto! Vamos lançar sua primeira compra.", {
          description: "Você será redirecionado em instantes...",
          duration: 3000,
        });

        setTimeout(() => {
          window.location.href = "/cartoes-de-credito";
        }, 1200);

        return;
      }

      // ✅ Fluxo normal
      setExpenseTypeDialog(false);
      setEditingExpenseType(null);
      setExpenseTypeData({ name: "", category_id: "" });
      loadData();
    },    
    errorMessage: "Erro ao salvar tipo de despesa.",
  });
};

  const openEditExpenseCategory = (cat: ExpenseCategory) => {
    setEditingExpenseCategory(cat.id);
    setExpenseCategoryData({
      name: cat.name,
      color: cat.color,
      is_credit_card: cat.is_credit_card || false,
      payment_day: cat.payment_day ? cat.payment_day.toString() : "",
      closing_days: cat.closing_days ? cat.closing_days.toString() : ""
    });
    setExpenseCategoryDialog(true);
  };

  const activeExpenseCategories = expenseCategories.filter(c => !c.is_archived);
  const archivedExpenseCategories = expenseCategories.filter(c => c.is_archived);

  const isPaymentDayInvalid = expenseCategoryData.is_credit_card &&
    expenseCategoryTouched.payment_day &&
    (
      !expenseCategoryData.payment_day.trim() ||
      parseInt(expenseCategoryData.payment_day) < 1 ||
      parseInt(expenseCategoryData.payment_day) > 31 ||
      isNaN(parseInt(expenseCategoryData.payment_day))
    );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
        <p className="text-muted-foreground">Gerencie cadastros básicos do sistema</p>
      </div>

      <Tabs value={activeTab} onValueChange={(val) => setSearchParams({ tab: val })} className="w-full">
        <TabsList className="grid w-full grid-cols-2 h-auto gap-2 md:grid-cols-5 md:h-10 md:gap-0">
          <TabsTrigger value="people">Pessoas</TabsTrigger>
          <TabsTrigger value="income">Categorias de Receita</TabsTrigger>
          <TabsTrigger value="expense-categories">Categorias de Despesa</TabsTrigger>
          <TabsTrigger value="expense-types">Tipos de Despesa</TabsTrigger>
          <TabsTrigger value="notifications">Notificações</TabsTrigger>
        </TabsList>

        <TabsContent value="people" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Pessoas
              </CardTitle>
              <Dialog open={personDialog} onOpenChange={setPersonDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-2">
                    <Plus className="h-4 w-4" />
                    Adicionar
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingPerson ? "Editar" : "Adicionar"} Pessoa</DialogTitle>
                    <DialogDescription className="hidden">
                      Gerencie o cadastro de pessoas.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handlePersonSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="person-name">Nome</Label>
                      <Input
                        id="person-name"
                        name="name"
                        value={personName}
                        onChange={(e) => setPersonName(e.target.value)}
                        placeholder="Nome da pessoa"
                        required
                        disabled={isLoading}
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {editingPerson ? "Salvar" : "Adicionar"}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent className="space-y-2">
              {people.filter(p => p.name !== "Saldo Anterior").map((person) => (
                <div key={person.id} className="flex items-center justify-between rounded-lg border p-3">
                  <span>{person.name}</span>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditingPerson(person.id); setPersonName(person.name); setPersonDialog(true); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDeleteRequest(person.id, person.name, 'person')}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="income" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Categorias de Receita
              </CardTitle>
              <Dialog open={incomeCategoryDialog} onOpenChange={setIncomeCategoryDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-2">
                    <Plus className="h-4 w-4" />
                    Adicionar
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingIncomeCategory ? "Editar" : "Adicionar"} Categoria</DialogTitle>
                    <DialogDescription className="hidden">
                      Gerencie as categorias de receita.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleIncomeCategorySubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="income-cat-name">Nome</Label>
                      <Input
                        id="income-cat-name"
                        name="name"
                        value={incomeCategoryName}
                        onChange={(e) => setIncomeCategoryName(e.target.value)}
                        placeholder="Ex: Salário, Aluguel"
                        required
                        disabled={isLoading}
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>{editingIncomeCategory ? "Salvar" : "Adicionar"}</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent className="space-y-2">
              {incomeCategories.map((category) => (
                <div key={category.id} className="flex items-center justify-between rounded-lg border p-3">
                  <span>{category.name}</span>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditingIncomeCategory(category.id); setIncomeCategoryName(category.name); setIncomeCategoryDialog(true); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDeleteRequest(category.id, category.name, 'income')}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expense-categories" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <CardTitle className="flex items-center gap-2">
                  <TrendingDown className="h-5 w-5" />
                  Categorias de Despesa
                </CardTitle>
              </div>
              <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-4">

              <Dialog open={expenseCategoryDialog} onOpenChange={(open) => { setExpenseCategoryDialog(open); if (!open) { setEditingExpenseCategory(null); setExpenseCategoryTouched({}); } }}>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-2">
                    <Plus className="h-4 w-4" />
                    Adicionar
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingExpenseCategory ? "Editar" : "Adicionar"} Categoria</DialogTitle>
                    <DialogDescription className="hidden">
                      Gerencie as categorias de despesa.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleExpenseCategorySubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="expense-cat-name">Nome</Label>
                      <Input
                        id="expense-cat-name"
                        name="name"
                        value={expenseCategoryData.name}
                        onChange={(e) => setExpenseCategoryData({ ...expenseCategoryData, name: e.target.value })}
                        placeholder="Ex: Moradia, Transporte"
                        required
                        disabled={isLoading}
                      />
                    </div>

                    <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label htmlFor="is-credit-card" className="text-base font-semibold flex items-center gap-2">
                            <CreditCard className="h-4 w-4" />
                            É Cartão de Crédito?
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Habilita parcelamento inteligente
                          </p>
                        </div>
                        <Switch
                          id="is-credit-card"
                          checked={expenseCategoryData.is_credit_card}
                          disabled={isLoading}
                          onCheckedChange={(checked) => setExpenseCategoryData({ ...expenseCategoryData, is_credit_card: checked })}
                        />
                      </div>

                      {expenseCategoryData.is_credit_card && (
                        <div className="pt-2 grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-1">
                          <div className="space-y-1">
                            <Label htmlFor="payment-day" className="text-sm">Dia Vencimento</Label>
                            <div className="flex items-center gap-2">
                              <CalendarClock className="h-4 w-4 text-muted-foreground" />
                              <Input
                                id="payment-day"
                                type="number"
                                min="1"
                                max="31"
                                placeholder="Dia (ex: 10)"
                                value={expenseCategoryData.payment_day}
                                onChange={(e) => setExpenseCategoryData({ ...expenseCategoryData, payment_day: e.target.value })}                                
                                onBlur={() => handleExpenseCategoryBlur('payment_day')}
                                className={cn("w-full", isPaymentDayInvalid && "border-destructive")}
                                disabled={isLoading}
                                required={expenseCategoryData.is_credit_card}
                              />
                              {isPaymentDayInvalid && (
                                <p className="text-[10px] text-destructive animate-in fade-in">
                                  Dia inválido (1-31).
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="closing-days" className="text-sm">Dias p/ Fechamento</Label>
                            <div className="flex items-center gap-2">
                              <CalendarRange className="h-4 w-4 text-muted-foreground" />
                              <Input
                                id="closing-days"
                                type="number"
                                min="0"
                                max="15"
                                placeholder="Ex: 7"
                                value={expenseCategoryData.closing_days}
                                onChange={(e) => setExpenseCategoryData({ ...expenseCategoryData, closing_days: e.target.value })}
                                disabled={isLoading}
                                className="w-full"
                              />
                            </div>
                            <span className="text-[10px] text-muted-foreground leading-none block pt-1">
                              Dias antes do vencimento que a fatura fecha (Melhor dia).
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label>Cor</Label>
                      <div className="grid grid-cols-8 gap-2">
                        {colorOptions.map((color) => (
                          <button
                            key={color}
                            type="button"
                            className={`h-10 w-10 rounded-lg border-2 transition-all ${expenseCategoryData.color === color ? "border-primary scale-110" : "border-transparent"}`}
                            style={{ backgroundColor: color }}
                            disabled={isLoading}
                            onClick={() => setExpenseCategoryData({ ...expenseCategoryData, color })}
                            aria-label={`Selecionar cor ${color}`}
                          />
                        ))}
                      </div>
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>{editingExpenseCategory ? "Salvar" : "Adicionar"}</Button>
                  </form>
                </DialogContent>
              </Dialog>
              <div className="flex items-center space-x-2">
                  <Switch id="show-archived-categories" checked={showArchivedCategories} onCheckedChange={setShowArchivedCategories} />
                  <Label htmlFor="show-archived-categories" className="text-xs sm:text-sm">Mostrar arquivadas</Label>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {activeExpenseCategories.map((category) => (
                <div key={category.id} className="flex items-center justify-between rounded-lg border p-3 bg-card">
                  <div className="flex items-center gap-3">
                    <div className="h-4 w-4 rounded-full" style={{ backgroundColor: category.color }} />
                    <div className="flex flex-col">
                      <span className="flex items-center gap-2">
                        {category.name}
                        {category.is_credit_card && (
                          <CreditCard className="h-3 w-3 text-muted-foreground" aria-label="Cartão de Crédito" />
                        )}
                      </span>
                      {category.is_credit_card && category.payment_day && (
                        <div className="flex flex-col text-[10px] text-muted-foreground">
                          <span>Vence dia {category.payment_day}</span>
                          {category.closing_days ? <span>Fecha {category.closing_days} dias antes</span> : null}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEditExpenseCategory(category)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {category.is_credit_card && (
                      <Button variant="ghost" size="icon" onClick={() => handleToggleArchive(category.id, !!category.is_archived)} title="Arquivar Cartão">
                        <Archive className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => handleDeleteRequest(category.id, category.name, 'expense')}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
              {showArchivedCategories && archivedExpenseCategories.length > 0 && (
                <div className="pt-4">
                  <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Categorias Arquivadas</h3>
                  <div className="space-y-2">
                    {archivedExpenseCategories.map((category) => (
                      <div key={category.id} className="flex items-center justify-between rounded-lg border p-3 bg-muted/50 opacity-70">
                        <div className="flex items-center gap-3">
                          <div className="h-4 w-4 rounded-full" style={{ backgroundColor: category.color }} />
                          <div className="flex flex-col">
                            <span className="flex items-center gap-2">
                              {category.name}
                              {category.is_credit_card && (
                                <CreditCard className="h-3 w-3 text-muted-foreground" aria-label="Cartão de Crédito" />
                              )}
                            </span>
                            {category.is_credit_card && category.payment_day && (
                              <div className="flex flex-col text-[10px] text-muted-foreground">
                                <span>Vence dia {category.payment_day}</span>
                                {category.closing_days ? <span>Fecha {category.closing_days} dias antes</span> : null}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {category.is_credit_card && (
                            <Button variant="ghost" size="icon" onClick={() => handleToggleArchive(category.id, !!category.is_archived)} title="Restaurar Cartão">
                              <ArchiveRestore className="h-4 w-4 text-primary" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expense-types" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-5 w-5" />
                Tipos de Despesa
              </CardTitle>
              <Dialog open={expenseTypeDialog} onOpenChange={setExpenseTypeDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-2">
                    <Plus className="h-4 w-4" />
                    Adicionar
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingExpenseType ? "Editar" : "Adicionar"} Tipo de Despesa</DialogTitle>
                    <DialogDescription className="hidden">
                      Gerencie os tipos específicos de saídas dentro das categorias.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleExpenseTypeSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="expense-type-cat">Categoria Pai</Label>
                      <select
                        id="expense-type-cat"
                        name="category_id"
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                        value={expenseTypeData.category_id}
                        onChange={(e) => setExpenseTypeData({ ...expenseTypeData, category_id: e.target.value })}
                        disabled={isLoading}
                        required
                      >
                        <option value="">Selecione</option>
                        {expenseCategories.map((cat) => (<option key={cat.id} value={cat.id}>{cat.name}</option>))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="expense-type-name">Nome do Tipo</Label>
                      <Input
                        id="expense-type-name"
                        name="name"
                        value={expenseTypeData.name}
                        onChange={(e) => setExpenseTypeData({ ...expenseTypeData, name: e.target.value })}
                        placeholder="Ex: Prestação do carro, Seguro, IPVA"
                        disabled={isLoading}
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={isLoading}>{editingExpenseType ? "Salvar" : "Adicionar"}</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent className="space-y-4">
              {expenseCategories.map((category) => {
                const types = expenseTypes.filter((t) => t.category_id === category.id);
                if (types.length === 0) return null;

                return (
                  <div key={category.id}>
                    <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: category.color }} />
                      {category.name}
                      {category.is_credit_card && <CreditCard className="h-3 w-3 ml-1" />}
                    </div>
                    <div className="space-y-2">
                      {types.map((type) => (
                        <div key={type.id} className="flex items-center justify-between rounded-lg border p-3 pl-6">
                          <span>{type.name}</span>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="icon" onClick={() => { setEditingExpenseType(type.id); setExpenseTypeData({ name: type.name, category_id: type.category_id }); setExpenseTypeDialog(true); }}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDeleteRequest(type.id, type.name, 'type')}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="space-y-4">
          <Alert variant="destructive">
            <TriangleAlert className="h-4 w-4" />
            <AlertTitle>Funcionalidade em Desenvolvimento</AlertTitle>
            <AlertDescription>
              O sistema de notificações ainda está em fase de testes. Inconsistências e falhas podem ocorrer. Agradecemos a sua compreensão.
            </AlertDescription>
          </Alert>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BellRing className="h-5 w-5" />
                Configurações de Notificação
              </CardTitle>
              <CardDescription>
                Gerencie como e quando você recebe alertas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {!isLoadingNotifications && notificationSettings ? (
                <>
                  <div className="flex items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <ShadcnLabel htmlFor="push-enabled" className="text-base font-medium">
                        Notificações Push
                      </ShadcnLabel>
                      <p className="text-sm text-muted-foreground">
                        Receber alertas no seu dispositivo.
                      </p>
                    </div>
                    <Switch
                      id="push-enabled"
                      checked={notificationSettings.push_enabled}
                      onCheckedChange={(checked) => setNotificationSettings && setNotificationSettings(prev => prev ? { ...prev, push_enabled: checked } : null)}
                    />
                  </div>

                  <div className="space-y-4 pl-4 border-l-2 ml-2">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <ShadcnLabel htmlFor="upcoming-bills-alert" className="font-medium">
                          Contas a Vencer
                        </ShadcnLabel>
                        <p className="text-sm text-muted-foreground">
                          Lembretes de contas próximas do vencimento.
                        </p>
                      </div>
                      <Switch
                        id="upcoming-bills-alert"
                        checked={notificationSettings.alerts.upcoming_bills}
                        onCheckedChange={(checked) => setNotificationSettings && setNotificationSettings(prev => prev ? { ...prev, alerts: { ...prev.alerts, upcoming_bills: checked } } : null)}
                        disabled={!notificationSettings.push_enabled}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <ShadcnLabel htmlFor="inactivity-alert" className="font-medium">
                          Lembrete de Inatividade
                        </ShadcnLabel>
                        <p className="text-sm text-muted-foreground">
                          Avisos para não esquecer de registrar seus gastos.
                        </p>
                      </div>
                      <Switch
                        id="inactivity-alert"
                        checked={notificationSettings.alerts.inactivity_reminder}
                        onCheckedChange={(checked) => setNotificationSettings && setNotificationSettings(prev => prev ? { ...prev, alerts: { ...prev.alerts, inactivity_reminder: checked } } : null)}
                        disabled={!notificationSettings.push_enabled}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row justify-between items-center gap-4 pt-4 border-t">
                    <Button variant="outline" onClick={handleTestNotification} disabled={!notificationSettings.push_enabled || isSendingTest || isSavingNotifications}>
                      {isSendingTest ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <BellRing className="mr-2 h-4 w-4" />}
                      Testar Notificação
                    </Button>
                    <Button onClick={handleNotificationSettingsSave} disabled={isSavingNotifications || !notificationSettingsChanged}>
                      {isSavingNotifications ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      {isSavingNotifications ? "Salvando..." : "Salvar Alterações"}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!deleteConfirmation} onOpenChange={() => setDeleteConfirmation(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {deleteConfirmation?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O item será removido permanentemente das configurações.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={isLoading}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <OnboardingAlert
        isOpen={showCreateExpenseTypeModal}
        onOpenChange={setShowCreateExpenseTypeModal}
        title="Ótimo! Próximo Passo..."
        actionText="Criar Tipo de Despesa"
        onAction={() => {
          setShowCreateExpenseTypeModal(false);
          // Navega para a aba correta
          setSearchParams({ tab: 'expense-types' });
        }}
      >
        <p>Agora que seu cartão de crédito foi criado, o ideal é criar um tipo de despesa para ele.</p>
        <ol className="list-decimal list-inside space-y-2 bg-muted/50 p-3 rounded-md mt-3">
          <li>Clique no botão abaixo para ir à aba <strong>Tipos de Despesa</strong>.</li>
          <li>Clique em "Adicionar".</li>
          <li>Selecione a Categoria do seu cartão recém-criado.</li>
          <li>Crie um tipo genérico, como <strong>"Compras do Cartão"</strong>. Depois você pode criar outros mais específicos se quiser.</li>
        </ol>
      </OnboardingAlert>

      <FinancialLoadingOverlay
        isSaving={isLoading}
        isSuccess={isSuccess}
        hasError={hasError}
        text={loadingText}
        successText={successText}
        errorText={errorText}
      />

    </div>
  );
}