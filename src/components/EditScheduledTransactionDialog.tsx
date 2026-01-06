import { useState, useEffect } from "react";
import { useTransactionValidation } from "@/hooks/useTransactionValidation";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";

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
}
interface ExpenseType {
  id: string;
  name: string;
  category_id: string;
}
interface ScheduledTransaction {
  id: string;
  type: string;
  amount: number;
  description: string | null;
  start_date: string;
  next_execution_date: string | null;
  frequency: string;
  occurrences: number | null;
  remaining_occurrences: number | null;
  person_id: string | null;
  income_category_id: string | null;
  expense_category_id: string | null;
  expense_type_id: string | null;
}
interface Props {
  transaction: ScheduledTransaction;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditScheduledTransactionDialog({ transaction, onClose, onSuccess }: Props) {
  const { user } = useAuth();
  const { validate } = useTransactionValidation();
  const [people, setPeople] = useState<Person[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<IncomeCategory[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([]);
  const [filteredTypes, setFilteredTypes] = useState<ExpenseType[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    type: transaction.type as "income" | "expense",
    amount: (transaction.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
    description: transaction.description || "",
    start_date: transaction.next_execution_date || transaction.start_date,
    frequency: transaction.frequency,
    occurrences: (transaction.remaining_occurrences ?? transaction.occurrences)?.toString() || "",
    person_id: transaction.person_id || "",
    income_category_id: transaction.income_category_id || "",
    expense_category_id: transaction.expense_category_id || "",
    expense_type_id: transaction.expense_type_id || "",
  });
  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);
  useEffect(() => {
    if (formData.expense_category_id) {
      const filtered = expenseTypes.filter(
        (type) => type.category_id === formData.expense_category_id
      );
      setFilteredTypes(filtered);
    } else {
      setFilteredTypes([]);
    }
  }, [formData.expense_category_id, expenseTypes]);
  const loadData = async () => {
    const [peopleResult, incomeCatResult, expenseCatResult, expenseTypesResult] = await Promise.all([
      supabase.from("people").select("*").eq("user_id", user!.id),
      supabase.from("income_categories").select("*").eq("user_id", user!.id),
      supabase.from("expense_categories").select("*").eq("user_id", user!.id),
      supabase.from("expense_types").select("*").eq("user_id", user!.id),
    ]);
    if (peopleResult.data) setPeople(peopleResult.data);
    if (incomeCatResult.data) setIncomeCategories(incomeCatResult.data);
    if (expenseCatResult.data) setExpenseCategories(expenseCatResult.data);
    if (expenseTypesResult.data) setExpenseTypes(expenseTypesResult.data);
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const rawAmount = formData.amount.replace(/[^\d,]/g, "").replace(",", ".");

    const isValid = validate({
      amount: rawAmount,
      categoryId: formData.type === 'income' ? formData.income_category_id : formData.expense_category_id,
      personId: formData.type === 'income' ? formData.person_id : undefined,
      typeId: formData.expense_type_id,
      transactionType: formData.type,
      requireType: formData.type === 'expense',
    });

    if (!isValid) {
      return;
    }

    const inputOccurrences = formData.occurrences ? parseInt(formData.occurrences) : null;
    let newTotalOccurrences = inputOccurrences;
    let newRemainingOccurrences = inputOccurrences;

    // Se a transação já tinha um número de ocorrências, o input representa o restante.
    // Calculamos o novo total somando o que já foi pago.
    if (transaction.occurrences && transaction.remaining_occurrences != null && inputOccurrences != null) {
      const paidCount = transaction.occurrences - transaction.remaining_occurrences;
      newRemainingOccurrences = inputOccurrences;
      newTotalOccurrences = inputOccurrences + paidCount;
    }

    setIsSubmitting(true);

    const updateTransaction = async () => {
        const data = {
          amount: parseFloat(rawAmount),
          description: formData.description || null,
          start_date: formData.start_date,
          next_execution_date: formData.start_date,
          frequency: formData.frequency,
          occurrences: formData.frequency === "once" ? null : newTotalOccurrences,
          remaining_occurrences: formData.frequency === "once" ? null : newRemainingOccurrences,
          person_id: formData.type === "income" ? formData.person_id : (formData.person_id || null),
          income_category_id: formData.type === "income" ? formData.income_category_id : null,
          expense_category_id: formData.type === "expense" ? formData.expense_category_id : null,
          expense_type_id: formData.type === "expense" ? formData.expense_type_id : null,
        };
        const { error } = await supabase
          .from("scheduled_transactions")
          .update(data)
          .eq("id", transaction.id);
        if (error) throw error;
    };

    const updatePromise = updateTransaction();
    const minDelayPromise = new Promise(resolve => setTimeout(resolve, 1500));

    try {
        await Promise.all([updatePromise, minDelayPromise]);
        toast.success("Agendamento atualizado com sucesso!");
        onSuccess();
    } catch (error) {
        toast.error("Erro ao atualizar agendamento");
        await minDelayPromise;
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto w-[95vw]">
        <DialogHeader>
          <DialogTitle>Editar Transação Agendada</DialogTitle>
          {/* Descrição adicionada */}
          <DialogDescription className="hidden">
            Edite os detalhes da transação agendada selecionada.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Valor *</Label>
              <Input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={formData.amount}
                onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "");
                    const formatted = (Number(value) / 100).toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                    });
                    setFormData({ ...formData, amount: formatted });
                }}
                placeholder="R$ 0,00"
              />
            </div>

            <div>
              <Label>Data de Início *</Label>
              <Input
                type="date"
                value={formData.start_date}
                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Frequência *</Label>
              <Select
                value={formData.frequency}
                onValueChange={(value) => setFormData({ ...formData, frequency: value, occurrences: value === "once" ? "" : formData.occurrences })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="once">Uma vez</SelectItem>
                  <SelectItem value="daily">Diário</SelectItem>
                  <SelectItem value="weekly">Semanal</SelectItem>
                  <SelectItem value="monthly">Mensal</SelectItem>
                  <SelectItem value="yearly">Anual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.frequency !== "once" && (
              <div>
                <Label>Número de Ocorrências</Label>
                <Input
                  type="number"
                  value={formData.occurrences}
                  onChange={(e) => setFormData({ ...formData, occurrences: e.target.value })}
                  placeholder="Deixe vazio para indeterminado"
                />
              </div>
            )}
          </div>

          {formData.type === "income" ? (
            <>
              <div>
                <Label>Pessoa *</Label>
                <Select
                  value={formData.person_id}
                  onValueChange={(value) => setFormData({ ...formData, person_id: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a pessoa" />
                  </SelectTrigger>
                  <SelectContent>
                    {people.map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Categoria de Entrada *</Label>
                <Select
                  value={formData.income_category_id}
                  onValueChange={(value) => setFormData({ ...formData, income_category_id: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    {incomeCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : (
            <>
              <div>
                <Label>Categoria de Despesa *</Label>
                <Select
                  value={formData.expense_category_id}
                  onValueChange={(value) => setFormData({ ...formData, expense_category_id: value, expense_type_id: "" })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    {expenseCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
                          {cat.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Tipo de Despesa *</Label>
                <Select
                  value={formData.expense_type_id}
                  onValueChange={(value) => setFormData({ ...formData, expense_type_id: value })}
                  disabled={!formData.expense_category_id}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredTypes.map((type) => (
                      <SelectItem key={type.id} value={type.id}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Responsável (Opcional)</Label>
                <Select
                  value={formData.person_id}
                  onValueChange={(value) => setFormData({ ...formData, person_id: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Nenhum" />
                  </SelectTrigger>
                  <SelectContent>
                    {people.map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          <div>
            <Label>Descrição</Label>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Descrição opcional"
              rows={1}
              className="h-10 min-h-[40px] resize-none"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 sm:gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
    
      {/* Movido para o final e fora do Dialog para garantir que o Portal fique por cima */}
      <FinancialLoadingOverlay isSaving={isSubmitting} text="ATUALIZANDO..." />
    </>
  );
}