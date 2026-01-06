import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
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
import { Plus, Pencil, Trash2, Target } from "lucide-react";
import { useFinancialAction } from "@/hooks/useFinancialAction";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";

interface Budget {
  id: string;
  expense_category_id: string;
  month: number;
  year: number;
  limit_amount: number;
  alert_threshold: number;
  expense_categories?: { name: string; color: string };
}

interface ExpenseCategory {
  id: string;
  name: string;
  color: string;
}

export function BudgetManager() {
  const { user } = useAuth();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();
  
  const [formData, setFormData] = useState({
    expense_category_id: "",
    month: currentMonth.toString(),
    year: currentYear.toString(),
    limit_amount: "",
    alert_threshold: "80",
  });

  const { execute, isLoading, isSuccess, hasError, loadingText, successText, errorText } = useFinancialAction();

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    const [budgetsResult, categoriesResult] = await Promise.all([
      supabase
        .from("budgets")
        .select("*, expense_categories(name, color)")
        .eq("user_id", user!.id)
        .order("year", { ascending: false })
        .order("month", { ascending: false }),
      supabase
        .from("expense_categories")
        .select("*")
        .eq("user_id", user!.id),
    ]);

    if (budgetsResult.data) setBudgets(budgetsResult.data as Budget[]);
    if (categoriesResult.data) setCategories(categoriesResult.data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.expense_category_id || !formData.limit_amount || !formData.alert_threshold) {
      toast.error("Preencha todos os campos obrigatórios");
      return;
    }

    const threshold = parseInt(formData.alert_threshold);
    if (threshold < 75 || threshold > 99) {
      toast.error("A porcentagem de alerta deve estar entre 75% e 99%");
      return;
    }

    const rawLimit = parseFloat(formData.limit_amount.replace(/[^\d,]/g, "").replace(",", "."));

    execute({
      loadingText: editingId ? "ATUALIZANDO ORÇAMENTO..." : "CRIANDO ORÇAMENTO...",
      action: async () => {
        const data = {
          user_id: user!.id,
          expense_category_id: formData.expense_category_id,
          month: parseInt(formData.month),
          year: parseInt(formData.year),
          limit_amount: rawLimit,
          alert_threshold: threshold,
        };

        const { error } = editingId
          ? await supabase.from("budgets").update(data).eq("id", editingId)
          : await supabase.from("budgets").insert([data]);

        if (error) {
          if (error.code === "23505") {
            throw new Error("Já existe um orçamento para esta categoria neste mês.");
          }
          throw error;
        }
      },
      onSuccess: () => {
        resetForm();
        loadData();
      },
      successMessage: editingId ? "Orçamento atualizado!" : "Orçamento criado!",
      errorMessage: (err: any) => err.message || "Erro ao salvar orçamento."
    });
  };

  const handleEdit = (budget: Budget) => {
    setEditingId(budget.id);
    setFormData({
      expense_category_id: budget.expense_category_id,
      month: budget.month.toString(),
      year: budget.year.toString(),
      limit_amount: (budget.limit_amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
      alert_threshold: budget.alert_threshold?.toString() || "80",
    });
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const idToDelete = deleteId;
    setDeleteId(null);

    execute({
      loadingText: "EXCLUINDO ORÇAMENTO...",
      action: async () => {
        const { error } = await supabase.from("budgets").delete().eq("id", idToDelete);
        if (error) throw error;
      },
      onSuccess: loadData,
      successMessage: "Orçamento excluído!",
      errorMessage: "Erro ao excluir orçamento."
    });
  };

  const resetForm = () => {
    setDialogOpen(false);
    setEditingId(null);
    setFormData({
      expense_category_id: "",
      month: currentMonth.toString(),
      year: currentYear.toString(),
      limit_amount: "",
      alert_threshold: "80",
    });
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const getMonthName = (month: number) => {
    return new Date(2000, month - 1).toLocaleDateString("pt-BR", { month: "long" });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Target className="h-5 w-5" />
          Orçamentos Mensais
        </CardTitle>
        <Dialog open={dialogOpen} onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) resetForm();
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Adicionar
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Editar Orçamento" : "Novo Orçamento"}
              </DialogTitle>
              <DialogDescription className="hidden">
                Formulário para criar ou editar um orçamento mensal.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <Label htmlFor="budget-category">Categoria de Despesa *</Label>
                <Select
                  value={formData.expense_category_id}
                  onValueChange={(value) => setFormData({ ...formData, expense_category_id: value })}
                  name="category_id"
                >
                  <SelectTrigger id="budget-category">
                    <SelectValue placeholder="Selecione a categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="budget-month">Mês *</Label>
                  <Select
                    value={formData.month}
                    onValueChange={(value) => setFormData({ ...formData, month: value })}
                    name="month"
                  >
                    <SelectTrigger id="budget-month">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                        <SelectItem key={month} value={month.toString()}>
                          {getMonthName(month)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="budget-year">Ano *</Label>
                  <Select
                    value={formData.year}
                    onValueChange={(value) => setFormData({ ...formData, year: value })}
                    name="year"
                  >
                    <SelectTrigger id="budget-year">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 5 }, (_, i) => currentYear - 1 + i).map((year) => (
                        <SelectItem key={year} value={year.toString()}>
                          {year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="budget-limit">Limite (R$) *</Label>
                  <Input
                    id="budget-limit"
                    name="limit"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={formData.limit_amount}
                    onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "");
                        const formatted = (Number(value) / 100).toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                        });
                        setFormData({ ...formData, limit_amount: formatted });
                    }}
                    placeholder="R$ 0,00"
                  />
                </div>
                <div>
                  <Label htmlFor="budget-alert">Alerta (%) *</Label>
                  <Input
                    id="budget-alert"
                    name="alert_threshold"
                    type="number"
                    min="75"
                    max="99"
                    value={formData.alert_threshold}
                    onChange={(e) => setFormData({ ...formData, alert_threshold: e.target.value })}
                    placeholder="80"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 sm:gap-2 pt-4">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isLoading}>
                  {editingId ? "Atualizar" : "Adicionar"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {budgets.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">
              Nenhum orçamento configurado
            </p>
          ) : (
            budgets.map((budget) => (
              <div
                key={budget.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-3 border rounded-lg hover:bg-accent transition-colors gap-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-4 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: budget.expense_categories?.color }}
                  />
                  <div className="min-w-0">
                    <p className="font-medium truncate">{budget.expense_categories?.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {getMonthName(budget.month)} {budget.year}
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto border-t sm:border-t-0 pt-2 sm:pt-0 mt-1 sm:mt-0">
                  <div className="text-left sm:text-right">
                    <p className="font-semibold text-primary text-sm sm:text-base">
                      {formatCurrency(budget.limit_amount)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Alerta em {budget.alert_threshold}%
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleEdit(budget)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setDeleteId(budget.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Orçamento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O orçamento para este mês será removido.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Movido para o final */}
      <FinancialLoadingOverlay 
        isSaving={isLoading} 
        isSuccess={isSuccess}
        hasError={hasError}
        text={loadingText} 
        successText={successText}
        errorText={errorText}
      />
    </Card>
  );
}