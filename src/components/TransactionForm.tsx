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
import { ConfirmationDialog } from "@/components/modals/ConfirmationDialog";
import { OnboardingAlert } from "@/components/modals/OnboardingAlert";
import { useTransactionValidation } from "@/hooks/useTransactionValidation";
import { format } from "date-fns";
import { toast } from "sonner";
import { AlertCircle, Settings, Lightbulb } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";

export interface TransactionFormData {
  amount: string;
  date: string;
  description: string;
  person_id: string;
  category_id: string;
  expense_type_id: string;
  frequency?: string;
  occurrences?: string;
}

interface Person {
  id: string;
  name: string;
}

interface Category {
  id: string;
  name: string;
  color?: string;
  is_credit_card?: boolean;
}

interface ExpenseType {
  id: string;
  name: string;
  category_id: string;
}

interface TransactionFormProps {
  type: "income" | "expense";
  initialData?: Partial<TransactionFormData>;
  people: Person[];
  categories: Category[];
  expenseTypes?: ExpenseType[];
  onSave: (data: TransactionFormData) => Promise<void>;
  onCancel: () => void;
  isEditing?: boolean;
  mode?: "regular" | "scheduled";
}

const defaultExpenseTypes: ExpenseType[] = [];

export function TransactionForm({
  type,
  initialData,
  people,
  categories,
  expenseTypes = defaultExpenseTypes,
  onSave,
  onCancel,
  isEditing = false,
  mode = "regular",
}: TransactionFormProps) {
  const navigate = useNavigate();
  const { validate } = useTransactionValidation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [showMissingPrereqs, setShowMissingPrereqs] = useState(false);

  useEffect(() => {
    if (people.length === 0 || categories.length === 0) {
      setShowMissingPrereqs(true);
    }
  }, [people, categories]);


  const [formData, setFormData] = useState<TransactionFormData>({
    amount: "",
    date: format(new Date(), "yyyy-MM-dd"),
    description: "",
    person_id: "",
    category_id: "",
    expense_type_id: "",
    frequency: "monthly",
    occurrences: "",
    ...initialData,
  });

  useEffect(() => {
    if (initialData) {
      const formattedAmount = initialData.amount 
        ? (Number(initialData.amount) / 1).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
        : "";
      setFormData((prev) => ({ ...prev, ...initialData, amount: formattedAmount }));
    }
  }, [initialData]);

  const [filteredTypes, setFilteredTypes] = useState<ExpenseType[]>([]);

  useEffect(() => {
    if (type === "expense" && formData.category_id) {
      const filtered = expenseTypes.filter(
        (t) => t.category_id === formData.category_id
      );
      setFilteredTypes(filtered);
    } else {
      setFilteredTypes([]);
    }
  }, [formData.category_id, expenseTypes, type]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const rawAmount = formData.amount.replace(/[^\d,]/g, "").replace(",", ".");

    if (mode === "scheduled" && !formData.frequency) {
      toast.error("Erro de validação", {
        description: "Selecione a frequência do agendamento.",
      });
      return;
    }

    if (
      !validate({
        amount: rawAmount,
        categoryId: formData.category_id,
        personId: formData.person_id,
        typeId: formData.expense_type_id,
        transactionType: type,
        requireType: type === "expense",
      })
    ) {
      return;
    }

    if (type === "expense") {
      const selectedCategory = categories.find(
        (c) => c.id === formData.category_id
      );
      if (selectedCategory?.is_credit_card) {
        toast.info("Atenção!", {
          description:
            "Para compras no cartão de crédito, utilize o botão 'Agendar Transação' ou 'Cartão de Crédito'.",
        });
        return;
      }
    }

    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setHasError(false);
    setConfirmOpen(false);

    try {
        const rawAmount = formData.amount.replace(/[^\d,]/g, "").replace(",", ".");
        const savePromise = onSave({ ...formData, amount: rawAmount });
        const minDelayPromise = new Promise(resolve => setTimeout(resolve, 1500));
        await Promise.all([savePromise, minDelayPromise]);
        
        setIsSubmitting(false);
        setTimeout(onCancel, 1000); // Fecha o dialog após a animação de sucesso
    } catch (error) {
        console.error("An error occurred during the save operation:", error);
        setHasError(true);
        setErrorText("FALHA AO SALVAR");
        setIsSubmitting(false);
    }
  };

  const hasPeople = people.length > 0;
  const hasCategories = categories.length > 0;

  let loadingText = "PROCESSANDO...";
  if (isEditing) {
      loadingText = "ATUALIZANDO...";
  } else if (mode === "scheduled") {
      loadingText = "AGENDANDO...";
  } else {
      loadingText = type === "income" ? "REGISTRANDO ENTRADA..." : "REGISTRANDO SAÍDA...";
  }

  let successText = "CONCLUÍDO!";
  if (isEditing) {
      successText = "ATUALIZADO!";
  } else if (mode === "scheduled") {
      successText = "AGENDADO!";
  } else {
      successText = "REGISTRADO!";
  }

  return (
    <>
      <OnboardingAlert
        isOpen={showMissingPrereqs}
        onOpenChange={(open) => {
          if (!open) {
            setShowMissingPrereqs(false);
            onCancel(); 
          }
        }}
        title="Cadastro Incompleto"
        actionText="Cadastrar Agora"
        onAction={() => {
          setShowMissingPrereqs(false);
          onCancel();
          navigate('/settings');
        }}
      >
          <p>
              Você não possui <strong>Pessoas</strong> ou{" "}
              <strong>Categorias</strong> cadastradas. Sem isso, o
              sistema não pode organizar sua {type === "income" ? "entrada" : "saída"}.
          </p>
      </OnboardingAlert>
        
      <form onSubmit={handleSubmit} noValidate>
        <fieldset disabled={showMissingPrereqs} className="space-y-4 pt-2">
          <div className="space-y-2">
              <Label htmlFor="amount">Valor *</Label>
              <Input
                  id="amount"
                  name="amount"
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
                  required
                  placeholder="R$ 0,00"
              />
          </div>
          <div className="space-y-2">
              <Label htmlFor="date">{mode === "scheduled" ? "Início *" : "Data *"}</Label>
              <Input
                  id="date"
                  name="date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
              />
          </div>

          {mode === "scheduled" && (
            <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
              <div className="space-y-2">
                <Label htmlFor="frequency">Frequência *</Label>
                <Select
                  value={formData.frequency}
                  onValueChange={(value) =>
                    setFormData({ ...formData, frequency: value })
                  }
                >
                  <SelectTrigger id="frequency" className="h-11">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Mensal</SelectItem>
                    <SelectItem value="weekly">Semanal</SelectItem>
                    <SelectItem value="daily">Diária</SelectItem>
                    <SelectItem value="yearly">Anual</SelectItem>
                    <SelectItem value="once">Única</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="occurrences">Repetições</Label>
                <Input
                  id="occurrences"
                  type="number"
                  placeholder="Ex: 12 (Vazio = Fixo)"
                  value={formData.occurrences}
                  onChange={(e) => setFormData({ ...formData, occurrences: e.target.value })}
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
              <Label htmlFor="category">Categoria *</Label>
              <Select
                  name="category_id"
                  value={formData.category_id}
                  onValueChange={(value) => setFormData({ ...formData, category_id: value, expense_type_id: "" })}
              >
                  <SelectTrigger id="category" className="h-11">
                      <SelectValue placeholder="Selecione a categoria..." />
                  </SelectTrigger>
                  <SelectContent>
                      {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                              <div className="flex items-center gap-2">
                                  {c.color && <div className="h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />}
                                  {c.name}
                              </div>
                          </SelectItem>
                      ))}
                  </SelectContent>
              </Select>
          </div>

          {type === "expense" && formData.category_id && filteredTypes.length === 0 ? (
              <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 rounded-lg space-y-3 animate-in slide-in-from-top-2">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-sm">
                      <Lightbulb className="h-4 w-4" /> Dica de Organização
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed text-left">
                      Você escolheu a categoria, mas falta criar os{" "}
                      <strong>tipos de gastos</strong> específicos para ela.
                  </p>
                  <Button
                      type="button"
                      onClick={() => {
                          onCancel();
                          navigate("/settings?tab=expense-types");
                      }}
                      variant="outline"
                      className="w-full h-10 border-amber-300 text-amber-700 font-bold hover:bg-amber-100"
                  >
                      Criar Tipos Agora
                  </Button>
              </div>
          ) : (
              type === "expense" && formData.category_id && (
                  <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                      <Label htmlFor="expense_type">Tipo de Despesa *</Label>
                      <Select
                          name="expense_type_id"
                          value={formData.expense_type_id}
                          onValueChange={(val) => setFormData({ ...formData, expense_type_id: val })}
                      >
                          <SelectTrigger id="expense_type" className="h-11">
                              <SelectValue placeholder="Selecione o detalhe..." />
                          </SelectTrigger>
                          <SelectContent>
                              {filteredTypes.map((t) => (
                                  <SelectItem key={t.id} value={t.id}>
                                      {t.name}
                                  </SelectItem>
                              ))}
                          </SelectContent>
                      </Select>
                  </div>
              )
          )}

          <div className="space-y-2">
              <Label htmlFor="person">Pessoa *</Label>
              <Select
                  name="person_id"
                  value={formData.person_id}
                  onValueChange={(value) => setFormData({ ...formData, person_id: value })}
              >
                  <SelectTrigger id="person" className="h-11">
                      <SelectValue placeholder="Selecione a pessoa..." />
                  </SelectTrigger>
                  <SelectContent>
                      {people.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                              {p.name}
                          </SelectItem>
                      ))}
                  </SelectContent>
              </Select>
          </div>
          <div className="space-y-2">
              <Label htmlFor="description">Descrição (Opcional)</Label>
              <Input
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Ex: Salário, Mercado..."
              />
          </div>
          <div className="flex gap-2 pt-2">
              <Button
                  type="button"
                  variant="outline"
                  onClick={onCancel}
                  className="flex-1 h-12"
              >
                  Cancelar
              </Button>
              <Button 
                  type="submit" 
                  className="flex-1 h-12 font-bold shadow-md"
                  disabled={type === "expense" && formData.category_id && filteredTypes.length === 0}
              >
                  {isEditing ? "Salvar" : "Adicionar"}
              </Button>
          </div>
        </fieldset>
      </form>

      <ConfirmationDialog
        isOpen={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isEditing ? "Salvar Alterações?" : "Confirmar Lançamento?"}
        description={
          isEditing 
            ? "Deseja atualizar os dados deste registro?" 
            : `Deseja registrar esta ${type === "income" ? "entrada" : "saída"} no seu histórico?`
        }
        onConfirm={handleConfirm}
        isConfirming={isSubmitting}
        confirmText={isSubmitting ? "Salvando..." : "Confirmar"}
      />

      {/* Movido para o final para garantir prioridade de renderização no DOM */}
      <FinancialLoadingOverlay 
        isSaving={isSubmitting} 
        hasError={hasError}
        text={loadingText} 
        successText={successText} 
        errorText={errorText}
      />
    </>
  );
}
