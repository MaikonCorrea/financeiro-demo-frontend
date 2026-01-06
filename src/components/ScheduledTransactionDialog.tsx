import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Calendar } from "lucide-react";
import { ScheduledTransactionForm } from "./ScheduledTransactionForm";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";
import { useFinancialAction } from "@/hooks/useFinancialAction";

interface Props {
  onSuccess?: () => void;
}

export function ScheduledTransactionDialog({ onSuccess }: Props = {}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { isLoading, hasError, isSuccess, setIsLoading, setHasError, setIsSuccess } = useFinancialAction();

  return (
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogTrigger asChild>
          <Button className="w-full sm:w-auto">
            <Calendar className="h-4 w-4 mr-2" />
            Agendar Transação
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto w-[95vw]">
          <DialogHeader>
            <DialogTitle>Agendar Transação</DialogTitle>
            <DialogDescription className="hidden">
              Preencha os detalhes para agendar uma nova transação recorrente ou única.
            </DialogDescription>
          </DialogHeader>
          <ScheduledTransactionForm 
            onSuccess={() => {
              setDialogOpen(false);
              onSuccess?.();
            }} 
            onCancel={() => setDialogOpen(false)} 
            setIsSaving={setIsLoading}
            setHasError={setHasError}
            setIsSuccess={setIsSuccess}
          />
          <FinancialLoadingOverlay
            isSaving={isLoading}
            hasError={hasError}
            isSuccess={isSuccess}
            text="CRIANDO AGENDAMENTO..."
            successText="CRIADO COM SUCESSO!"
            errorText="ERRO AO CRIAR!"
          />
        </DialogContent>
      </Dialog>
  );
}