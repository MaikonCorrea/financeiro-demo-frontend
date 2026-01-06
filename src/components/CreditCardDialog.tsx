import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScheduledTransactionForm } from "./ScheduledTransactionForm";

interface CreditCardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function CreditCardDialog({ open, onOpenChange, onSuccess }: CreditCardDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-20px)] sm:max-w-[500px] rounded-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            Novo Lançamento no Cartão
          </DialogTitle>
          <DialogDescription>
            Registre suas compras parceladas ou recorrentes no cartão de crédito.
          </DialogDescription>
        </DialogHeader>

        <div className="pt-4">
          <ScheduledTransactionForm
            mode="credit-card"
            onSuccess={() => {
              onOpenChange(false);
              onSuccess?.();
            }}
            onCancel={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}