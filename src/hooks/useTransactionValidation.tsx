import { toast } from "sonner";

interface ValidateOptions {
  amount: string | number;
  categoryId: string;
  personId?: string;
  typeId?: string;
  transactionType: "income" | "expense";
  requireType?: boolean;
}

export function useTransactionValidation() {
  const validate = ({
    amount,
    categoryId,
    personId,
    typeId,
    transactionType,
    requireType = false,
  }: ValidateOptions) => {
    const isIncome = transactionType === "income";

    // Validação de Valor
    if (!amount || amount === "0" || Number(amount) === 0) {
      toast.error("Valor inválido", {
        description: "Por favor, informe um valor maior que zero.",
      });
      return false;
    }

    // Validação de Categoria
    if (!categoryId) {
      toast.error("Categoria obrigatória", {
        description: "Selecione uma categoria para o lançamento.",
      });
      return false;
    }

    // Validação de Responsável (Obrigatório apenas para Entradas)
    if (isIncome && !personId) {
      toast.error("Responsável obrigatório", {
        description: "Informe quem recebeu este valor (Pessoa).",
      });
      return false;
    }

    // Validação de Tipo de Despesa (Opcional, usado na tela de Despesas)
    if (transactionType === "expense" && requireType && !typeId) {
      toast.error("Tipo de despesa obrigatório", {
        description: "Selecione o tipo específico da despesa.",
      });
      return false;
    }

    return true;
  };

  return { validate };
}
