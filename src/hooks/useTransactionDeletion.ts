import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useFinancialAction } from '@/hooks/useFinancialAction';
import { toast } from 'sonner';

export interface DeletableTransaction {
  id: string;
  description?: string | null;
  transaction_group_id?: string | null;
  paid_items_details?: Record<string, unknown>[] | null;
}

interface ScheduledTransactionInsert {
  id?: string;
  user_id?: string;
  type?: string;
  amount?: number;
  description?: string | null;
  start_date?: string;
  next_execution_date?: string | null;
  frequency?: string;
  is_active?: boolean;
  occurrences?: number | null;
  remaining_occurrences?: number | null;
  person_id?: string | null;
  income_category_id?: string | null;
  expense_category_id?: string | null;
  expense_type_id?: string | null;
  transaction_group_id?: string | null;
  installment_number?: number;
  total_installments?: number;
  created_at?: string;
  updated_at?: string;
  created_by_transaction_id?: string | null;
}

export function useTransactionDeletion(onSuccess: () => void) {
  const { user } = useAuth();
  const { execute, isLoading: isActionLoading, hasError, isSuccess, loadingText, successText, errorText } = useFinancialAction();
  const [transactionToDelete, setTransactionToDelete] = useState<DeletableTransaction | null>(null);
  const [deleteMode, setDeleteMode] = useState<'single' | 'group'>('single');
  const [restoreSchedule, setRestoreSchedule] = useState(true);

  const handleDeleteClick = (transaction: DeletableTransaction) => {
    setTransactionToDelete(transaction);
    setRestoreSchedule(true); // Padrão: Restaurar agendamento
    setDeleteMode('single'); // Padrão: Parcela única
  };

  const onDeleteConfirm = () => {
    if (!transactionToDelete) return;

    const toDelete = transactionToDelete;
    const currentDeleteMode = deleteMode;

    // Lógica para reverter um pagamento (restaurando o agendamento original)
    if (toDelete.paid_items_details && toDelete.paid_items_details.length > 0) {
      if (restoreSchedule) {
        execute({
          loadingText: "REVERTENDO PAGAMENTO...",
          successText: "AGENDAMENTO RESTAURADO!",
          action: async () => {
            if (!user) throw new Error("Usuário não autenticado.");
            
            const itemsToRestorePromises = toDelete.paid_items_details!.map(async (item) => {
              const cleanItem: Record<string, unknown> = {};
              const validKeys = [
                'id', 'user_id', 'type', 'amount', 'description', 'start_date',
                'next_execution_date', 'frequency', 'is_active', 'occurrences',
                'remaining_occurrences', 'person_id', 'income_category_id',
                'expense_category_id', 'expense_type_id', 'transaction_group_id',
                'installment_number', 'total_installments', 'created_at', 'updated_at',
                'created_by_transaction_id'
              ];

              for (const key of validKeys) { if (key in item) cleanItem[key] = item[key]; }

              if ('original_date' in item && item['original_date']) cleanItem['next_execution_date'] = item['original_date'];
              if (!cleanItem['user_id'] && user) cleanItem['user_id'] = user.id;
              if (cleanItem['amount'] === undefined || cleanItem['amount'] === null) cleanItem['amount'] = 0;
              if (!cleanItem['description']) cleanItem['description'] = 'Item restaurado';
              if (!cleanItem['start_date']) cleanItem['start_date'] = new Date().toISOString().split('T')[0];
              if (!cleanItem['frequency']) cleanItem['frequency'] = 'once';
              if (cleanItem['is_active'] === undefined) cleanItem['is_active'] = true;

              if (cleanItem['created_by_transaction_id']) {
                const { data: parentTx } = await supabase.from('transactions').select('id').eq('id', cleanItem['created_by_transaction_id'] as string).maybeSingle();
                if (!parentTx) delete cleanItem['created_by_transaction_id'];
              }
              return cleanItem;
            });

            const itemsToRestore = (await Promise.all(itemsToRestorePromises)).filter(item => (Number(item['amount']) || 0) > 0) as ScheduledTransactionInsert[];

            if (itemsToRestore.length > 0) {
              const { error: upsertError } = await supabase.from('scheduled_transactions').upsert(itemsToRestore, { onConflict: 'id' });
              if (upsertError) throw new Error(`Erro ao restaurar agendamentos: ${upsertError.message}`);
            }

            const { error: deleteError } = await supabase.from("transactions").delete().eq("id", toDelete.id);
            if (deleteError) throw deleteError;
          },
          onSuccess: () => {
            onSuccess();
            setTransactionToDelete(null);
          },
          errorMessage: "Erro ao reverter o pagamento."
        });
      } else {
        execute({
          loadingText: "EXCLUINDO...",
          successText: "REGISTRO EXCLUÍDO!",
          action: async () => {
             const { error: deleteError } = await supabase.from("transactions").delete().eq("id", toDelete.id);
             if (deleteError) throw deleteError;
          },
          onSuccess: () => { 
            onSuccess();
            setTransactionToDelete(null);
          },
          errorMessage: "Erro ao excluir registro."
        });
      }
    } else {
      // Lógica de exclusão padrão (parcela única ou compra completa)
      const isGroupDelete = currentDeleteMode === "group" && toDelete.transaction_group_id;
      execute({
        loadingText: isGroupDelete ? "EXCLUINDO COMPRA..." : "EXCLUINDO...",
        successText: isGroupDelete ? "COMPRA EXCLUÍDA!" : "REGISTRO EXCLUÍDO!",
        action: async () => {
          const query = isGroupDelete
            ? supabase.from("transactions").delete().eq("transaction_group_id", toDelete.transaction_group_id!)
            : supabase.from("transactions").delete().eq("id", toDelete.id);
          const { error } = await query;
          if (error) throw error;
        },
        onSuccess: () => {
          onSuccess();
          setTransactionToDelete(null);
        },
        errorMessage: "Erro ao excluir."
      });
    }
  };

  return { 
    transactionToDelete, setTransactionToDelete, 
    deleteMode, setDeleteMode, 
    restoreSchedule, setRestoreSchedule, 
    handleDeleteClick, onDeleteConfirm, 
    isActionLoading, hasError, isSuccess, loadingText, 
    successText, errorText
  };
}