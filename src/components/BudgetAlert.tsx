import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, CheckCircle, XCircle } from "lucide-react";

interface BudgetAlertProps {
  categoryName: string;
  spent: number;
  limit: number;
  color: string;
  threshold?: number;
}

export function BudgetAlert({ categoryName, spent, limit, color, threshold }: BudgetAlertProps) {
  const percentage = (spent / limit) * 100;
  const alertThreshold = threshold || 80;

  // Se não atingiu nem o limiar de alerta, não mostra nada
  if (percentage < alertThreshold) return null;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  // Lógica para definir a variante (cor) e a mensagem
  let variant: "default" | "destructive" | "success" | "warning" = "default";
  let Icon = AlertTriangle;
  let message = "";

  if (spent > limit) {
    // Caso 1: Estourou o orçamento (> 100%)
    variant = "destructive";
    Icon = XCircle;
    message = `Orçamento ultrapassado! Gasto: ${formatCurrency(spent)} de ${formatCurrency(limit)} (${percentage.toFixed(0)}%)`;
  } else if (spent === limit || percentage.toFixed(0) === "100") {
    // Caso 2: Atingiu exatamente o valor (== 100%)
    variant = "success";
    Icon = CheckCircle;
    message = `Você atingiu o valor exato do seu orçamento! (${formatCurrency(limit)})`;
  } else {
    // Caso 3: Está próximo do limite (>= threshold)
    variant = "warning";
    Icon = AlertTriangle;
    message = `Atenção! Você já gastou ${percentage.toFixed(0)}% do orçamento (Meta de alerta: ${alertThreshold}%)`;
  }

  return (
    <Alert variant={variant} className="mb-4">
      <Icon className="h-4 w-4" />
      <AlertDescription>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
          <span className="font-medium">{categoryName}:</span>
          <span>{message}</span>
        </div>
      </AlertDescription>
    </Alert>
  );
}