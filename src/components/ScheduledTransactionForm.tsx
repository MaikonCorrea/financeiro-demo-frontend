import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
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
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  format,
  setDate,
  subDays,
  isAfter,
  addMonths,
  isValid,
} from "date-fns";
import {
  InstallmentModal,
  InstallmentItem,
} from "@/components/InstallmentModal";
import { useTransactionValidation } from "@/hooks/useTransactionValidation";
import { CreditCard } from "lucide-react";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { useFinancialAction } from "@/hooks/useFinancialAction";
import {
  getAdjustedWorkDay,
  formatInstallmentDescription,
  calculateFirstInstallmentDate,
} from "@/lib/utils";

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
  is_credit_card?: boolean;
  payment_day?: number;
  is_archived?: boolean;
  closing_days?: number;
}
interface ExpenseType {
  id: string;
  name: string;
  category_id: string;
}
interface ScheduledTransactionFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  mode?: "default" | "credit-card";
  setIsSaving?: (value: boolean) => void;
  setHasError?: (value: boolean) => void;
  setIsSuccess?: (value: boolean) => void;
  type?: "income" | "expense";
}

export function ScheduledTransactionForm({
  onSuccess,
  onCancel,
  mode = "default",
  setIsSaving,
  setHasError,
  setIsSuccess,
  type = "expense",
}: ScheduledTransactionFormProps) {
  const { user } = useAuth();
  const { validate } = useTransactionValidation();
  const [people, setPeople] = useState<Person[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<IncomeCategory[]>(
    []
  );
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>(
    []
  );
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([]);
  const [filteredTypes, setFilteredTypes] = useState<ExpenseType[]>([]);
  const [installmentModalOpen, setInstallmentModalOpen] = useState(false);
  const {
    isLoading: isSubmitting,
    hasError: localHasError,
    isSuccess: localIsSuccess,
    loadingText,
    execute,
    setIsLoading,
    setHasError: setLocalHasError,
    setIsSuccess: setLocalIsSuccess,
  } = useFinancialAction();

  // Sincroniza o estado interno do hook com as props do pai, se existirem
  useEffect(() => {
    if (setIsSaving) setIsSaving(isSubmitting);
    if (setHasError) setHasError(localHasError);
    if (setIsSuccess) setIsSuccess(localIsSuccess);
  }, [
    isSubmitting,
    localHasError,
    localIsSuccess,
    setIsSaving,
    setHasError,
    setIsSuccess,
  ]);

  const [selectedCategoryPaymentDay, setSelectedCategoryPaymentDay] = useState<
    number | null
  >(null);
  const [calculatedInstallmentStartDate, setCalculatedInstallmentStartDate] =
    useState<Date | null>(null);
  const [formData, setFormData] = useState({
    type:
      mode === "credit-card" ? "expense" : type,
    amount: "",
    description: "",
    start_date: format(new Date(), "yyyy-MM-dd"),
    frequency: "once",
    occurrences: "",
    person_id: "",
    income_category_id: "",
    expense_category_id: "",
    expense_type_id: "",
  });
  useEffect(() => {
    // Este efeito filtra os tipos de despesa disponíveis com base na categoria selecionada.
    if (formData.expense_category_id) {
      const filtered = expenseTypes.filter(
        (type) => type.category_id === formData.expense_category_id
      );
      setFilteredTypes(filtered);
    } else {
      setFilteredTypes([]);
    }
  }, [formData.expense_category_id, expenseTypes]);

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      type: mode === "credit-card" ? "expense" : type,
    }));
  }, [type, mode]);

  useEffect(() => {
    const loadData = async () => {
      if (!user) return;
      const [
        peopleResult,
        incomeCatResult,
        expenseCatResult,
        expenseTypesResult,
      ] = await Promise.all([
        supabase.from("people").select("*").eq("user_id", user.id),
        supabase.from("income_categories").select("*").eq("user_id", user.id),
        supabase.from("expense_categories").select("*").eq("user_id", user.id),
        supabase.from("expense_types").select("*").eq("user_id", user.id),
      ]);
      if (peopleResult.data) setPeople(peopleResult.data);
      if (incomeCatResult.data) setIncomeCategories(incomeCatResult.data);
      if (expenseCatResult.data) {
        if (mode === "credit-card") {
          setExpenseCategories(
            expenseCatResult.data.filter(
              (c) => c.is_credit_card && !c.is_archived
            )
          );
        } else {
          setExpenseCategories(
            expenseCatResult.data.filter((c) => !c.is_credit_card)
          );
        }
      }
      if (expenseTypesResult.data) setExpenseTypes(expenseTypesResult.data);
    };
    loadData();
  }, [user, mode]);

  const handleCreditCardLogic = (category: ExpenseCategory) => {
    const purchaseDate = new Date(formData.start_date + "T12:00:00");
    const { firstInstallmentDate: firstInstallmentBaseDate, paymentDay } =
      calculateFirstInstallmentDate(purchaseDate, category);

    setSelectedCategoryPaymentDay(paymentDay);
    setCalculatedInstallmentStartDate(firstInstallmentBaseDate);
    setInstallmentModalOpen(true);
  };

  const handleInstallmentConfirm = async (installments: InstallmentItem[]) => {
    setInstallmentModalOpen(false);
    execute({
      loadingText: "LANÇANDO COMPRA...",
      action: async () => {
        if (!user) throw new Error("Usuário não autenticado");
        const groupId = crypto.randomUUID();
        const totalInstallments = installments.length;
        const categoryId = formData.expense_category_id;

        // A compra no cartão de crédito gera apenas agendamentos futuros.
        // O lançamento efetivo na tabela 'transactions' (histórico) ocorrerá
        // apenas no momento do pagamento da fatura do cartão.
        // A lógica anterior inseria na tabela 'transactions' no momento do cadastro,
        // o que causava duplicidade de despesas.
        // A verificação 'if (category?.is_credit_card)' também é redundante aqui,
        // pois esta função só é chamada para cartões.
        const scheduledToInsert = installments.map((inst) => {
          return {
            user_id: user!.id,
            type: "expense",
            amount: inst.amount,
            description: formatInstallmentDescription(
              formData.description,
              inst.number,
              totalInstallments
            ),
            start_date: formData.start_date,
            next_execution_date: format(inst.date, "yyyy-MM-dd"),
            frequency: "once",
            is_active: true,
            expense_category_id: categoryId,
            occurrences: 1,
            remaining_occurrences: 1,
            transaction_group_id: groupId,
            installment_number: inst.number,
            total_installments: totalInstallments,
          };
        });
        const { error: scheduledError } = await supabase
          .from("scheduled_transactions")
          .insert(scheduledToInsert);
        if (scheduledError) throw scheduledError;
      },
      onSuccess: () => {
        const totalInstallments = installments.length;
        toast.success(
          totalInstallments === 1
            ? "Compra lançada com sucesso!"
            : `Compra parcelada em ${totalInstallments}x registrada!`
        );
        resetForm();
        onSuccess?.();
      },
      errorMessage: "Erro ao salvar lançamento.",
    });
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const rawAmount = formData.amount.replace(/[^\d,]/g, "").replace(",", ".");

    const isValid = validate({
      amount: rawAmount,
      categoryId:
        formData.type === "income"
          ? formData.income_category_id
          : formData.expense_category_id,
      personId: formData.type === "income" ? formData.person_id : undefined,
      typeId: formData.expense_type_id,
      transactionType: formData.type,
      requireType: formData.type === "expense",
    });

    if (!isValid) {
      return;
    }

    if (formData.type === "expense") {
      const selectedCategory = expenseCategories.find(
        (c) => c.id === formData.expense_category_id
      );
      if (selectedCategory?.is_credit_card) {
        handleCreditCardLogic(selectedCategory);
        return;
      }
    }

    execute({
      loadingText: "AGENDANDO...",
      action: async () => {
        if (!user) throw new Error("Usuário não autenticado");
        const data = {
          user_id: user.id,
          type: formData.type,
          amount: parseFloat(rawAmount),
          description: formData.description || null,
          start_date: formData.start_date,
          frequency: formData.frequency,
          occurrences:
            formData.frequency === "once"
              ? null
              : formData.occurrences
              ? parseInt(formData.occurrences)
              : null,
          remaining_occurrences:
            formData.frequency === "once"
              ? null
              : formData.occurrences
              ? parseInt(formData.occurrences)
              : null,
          next_execution_date: formData.start_date,
          person_id:
            formData.type === "income"
              ? formData.person_id
              : formData.person_id || null,
          income_category_id:
            formData.type === "income" ? formData.income_category_id : null,
          expense_category_id:
            formData.type === "expense" ? formData.expense_category_id : null,
          expense_type_id:
            formData.type === "expense" ? formData.expense_type_id : null,
          is_active: true,
        };
        const { error } = await supabase
          .from("scheduled_transactions")
          .insert([data]);
        if (error) throw error;
      },
      successMessage: "Agendamento criado com sucesso!",
      errorMessage: "Erro ao criar agendamento",
      onSuccess: () => {
        resetForm();
        onSuccess?.();
      },
    });
  };
  const resetForm = () => {
    setInstallmentModalOpen(false);
    setFormData({
      type: mode === "credit-card" ? "expense" : type,
      amount: "",
      description: "",
      start_date: format(new Date(), "yyyy-MM-dd"),
      frequency: "once",
      occurrences: "",
      person_id: "",
      income_category_id: "",
      expense_category_id: "",
      expense_type_id: "",
    });
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="sched-amount">Valor *</Label>
            <Input
              id="sched-amount"
              name="amount"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={formData.amount}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, "");
                const formatted = (Number(value) / 100).toLocaleString(
                  "pt-BR",
                  {
                    style: "currency",
                    currency: "BRL",
                  }
                );
                setFormData({ ...formData, amount: formatted });
              }}
              placeholder="R$ 0,00"
            />
          </div>

          <div>
            <Label htmlFor="sched-date">Data de Início *</Label>
            <Input
              id="sched-date"
              name="start_date"
              type="date"
              value={formData.start_date}
              onChange={(e) =>
                setFormData({ ...formData, start_date: e.target.value })
              }
            />
          </div>
        </div>

        {formData.type === "income" ? (
          <>
            <div>
              <Label htmlFor="sched-person">Pessoa *</Label>
              <Select
                value={formData.person_id}
                onValueChange={(value) =>
                  setFormData({ ...formData, person_id: value })
                }
                name="person_id"
              >
                <SelectTrigger id="sched-person">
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
              <Label htmlFor="sched-inc-cat">Categoria de Entrada *</Label>
              <Select
                value={formData.income_category_id}
                onValueChange={(value) =>
                  setFormData({ ...formData, income_category_id: value })
                }
                name="income_category_id"
              >
                <SelectTrigger id="sched-inc-cat">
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
              <Label htmlFor="sched-exp-cat">
                {mode === "credit-card"
                  ? "Cartão de Crédito *"
                  : "Categoria de Despesa *"}
              </Label>
              <Select
                value={formData.expense_category_id}
                onValueChange={(value) =>
                  setFormData({
                    ...formData,
                    expense_category_id: value,
                    expense_type_id: "",
                  })
                }
                name="expense_category_id"
              >
                <SelectTrigger id="sched-exp-cat">
                  <SelectValue placeholder="Selecione a categoria" />
                </SelectTrigger>
                <SelectContent>
                  {expenseCategories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      <div className="flex items-center gap-2">
                        {cat.is_credit_card ? (
                          <CreditCard className="w-3 h-3 text-primary" />
                        ) : (
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                        )}
                        {cat.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {mode === "credit-card" && expenseCategories.length === 0 && (
                <p className="text-xs text-muted-foreground mt-1">
                  Nenhum cartão encontrado. Cadastre uma categoria do tipo
                  "Cartão de Crédito" em Configurações.
                </p>
              )}
            </div>

            {/* Este campo agora só aparece depois que uma categoria é selecionada, evitando o "pisca-pisca" da validação no carregamento. */}
            {formData.expense_category_id && (
              <div className="animate-in fade-in">
                <Label htmlFor="sched-exp-type">Tipo de Despesa *</Label>
                <Select
                  value={formData.expense_type_id}
                  onValueChange={(value) =>
                    setFormData({ ...formData, expense_type_id: value })
                  }
                  disabled={!formData.expense_category_id}
                  name="expense_type_id"
                >
                  <SelectTrigger id="sched-exp-type">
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
            )}

            <div>
              <Label htmlFor="sched-person-opt">Responsável (Opcional)</Label>
              <Select
                value={formData.person_id}
                onValueChange={(value) =>
                  setFormData({ ...formData, person_id: value })
                }
                name="person_id"
              >
                <SelectTrigger id="sched-person-opt">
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

        {/* Frequência só aparece se NÃO for cartão de crédito (ou se ainda não selecionou categoria) */}
        {mode !== "credit-card" &&
          !(
            formData.type === "expense" &&
            expenseCategories.find((c) => c.id === formData.expense_category_id)
              ?.is_credit_card
          ) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in">
              <div>
                <Label htmlFor="sched-freq">Frequência *</Label>
                <Select
                  value={formData.frequency}
                  onValueChange={(value) =>
                    setFormData({
                      ...formData,
                      frequency: value,
                      occurrences: value === "once" ? "" : formData.occurrences,
                    })
                  }
                  name="frequency"
                >
                  <SelectTrigger id="sched-freq">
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
                  <Label htmlFor="sched-occurrences">
                    Número de Ocorrências
                  </Label>
                  <Input
                    id="sched-occurrences"
                    name="occurrences"
                    type="number"
                    value={formData.occurrences}
                    onChange={(e) =>
                      setFormData({ ...formData, occurrences: e.target.value })
                    }
                    placeholder="Deixe vazio para indeterminado"
                  />
                </div>
              )}
            </div>
          )}

        <div>
          <Label htmlFor="sched-desc">Descrição</Label>
          <Textarea
            id="sched-desc"
            name="description"
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            placeholder="Descrição opcional"
            rows={1}
            className="h-10 min-h-[40px] resize-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:justify-end gap-3 pt-6">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              className="h-11"
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
          )}
          <Button
            type="submit"
            className="h-11 font-bold"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "Salvando..."
              : formData.type === "expense" &&
                expenseCategories.find(
                  (c) => c.id === formData.expense_category_id
                )?.is_credit_card
              ? "Continuar para Parcelamento"
              : "Agendar"}
          </Button>
        </div>
      </form>

      <InstallmentModal
        isOpen={installmentModalOpen}
        onOpenChange={setInstallmentModalOpen}
        totalAmount={parseFloat(
          formData.amount.replace(/[^\d,]/g, "").replace(",", ".") || "0"
        )}
        baseDate={
          calculatedInstallmentStartDate || new Date(formData.start_date)
        }
        onConfirm={handleInstallmentConfirm}
        paymentDay={selectedCategoryPaymentDay}
      />

      {!setIsSaving && (
        <FinancialLoadingOverlay
          isSaving={isSubmitting}
          hasError={localHasError}
          isSuccess={localIsSuccess}
          text={loadingText}
          successText="SUCESSO!"
          errorText="ERRO!"
        />
      )}
    </>
  );
}
