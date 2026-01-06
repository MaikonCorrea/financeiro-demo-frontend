import { BudgetManager } from "@/components/BudgetManager";

export default function Budgets() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Orçamentos Mensais</h1>
        <p className="text-muted-foreground">
          Defina limites de gastos para suas categorias e acompanhe sua economia
        </p>
      </div>
      
      {/* Apenas o gerenciador de orçamentos, sem misturar com agendamentos */}
      <div className="mt-6">
        <BudgetManager />
      </div>
    </div>
  );
}