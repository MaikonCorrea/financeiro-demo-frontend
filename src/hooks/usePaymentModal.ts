import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useFinancialAction } from "@/hooks/useFinancialAction";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { format, parseISO, addMonths, addWeeks, addDays, addYears, startOfDay, isBefore } from "date-fns";

export interface ScheduledTransaction {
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
  is_active: boolean;
  people?: { name: string };
  income_categories?: { name: string };
  expense_categories?: { name: string };
}

export function usePaymentModal(
  transaction: ScheduledTransaction | null,
  onClose: () => void,
  onSuccess: () => void
) {
  const { user } = useAuth();
  const { execute: executeAction, isLoading: isSubmitting, hasError, isSuccess, loadingText, successText, errorText } = useFinancialAction();

  const [paidAmount, setPaidAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState<Date>(new Date());
  const [isAnticipation, setIsAnticipation] = useState(false);
  const [installmentsToPay, setInstallmentsToPay] = useState("1");
  const [isDifferenceInterest, setIsDifferenceInterest] = useState(true);
  const [showConfirmation, setShowConfirmation] = useState(false);

  useEffect(() => {
    if (transaction) {
      setPaidAmount(
        (transaction.amount || 0).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        })
      );
      const nextDate = transaction.next_execution_date ? parseISO(transaction.next_execution_date) : new Date();
      const today = startOfDay(new Date());
      setPaymentDate(isBefore(nextDate, today) ? nextDate : today);
      setIsAnticipation(false);
      setInstallmentsToPay("1");
      setIsDifferenceInterest(true);
    }
  }, [transaction]);

  const paidAmountNum = useMemo(() => parseFloat(paidAmount.replace(/[^\d,]/g, "").replace(",", ".")) || 0, [paidAmount]);
  const numInstallments = useMemo(() => parseInt(installmentsToPay) || 1, [installmentsToPay]);
  const totalExpected = useMemo(() => transaction ? (isAnticipation ? transaction.amount * numInstallments : transaction.amount) : 0, [transaction, isAnticipation, numInstallments]);
  const difference = useMemo(() => paidAmountNum - totalExpected, [paidAmountNum, totalExpected]);
  const canAnticipate = useMemo(() => transaction && transaction.frequency !== 'once' && transaction.remaining_occurrences, [transaction]);

  const handlePreSubmit = () => {
    if (paidAmountNum <= 0) {
      toast.error("O valor do pagamento deve ser maior que zero.");
      return;
    }
    if (isAnticipation && transaction?.remaining_occurrences && numInstallments > transaction.remaining_occurrences) {
      toast.error("Não é possível antecipar mais parcelas do que o restante.");
      return;
    }
    setShowConfirmation(true);
  };

  const handleFinalSubmit = () => {
    if (!transaction || !user) return;
    setShowConfirmation(false);

    executeAction({
      loadingText: "PROCESSANDO PAGAMENTO...",
      successText: "PAGAMENTO REGISTRADO!",
      action: async () => {
        const description = `Pagamento: ${transaction.description || 'Agendamento'}${isAnticipation ? ` (Antecipação de ${numInstallments} parcelas)` : ''}`;
        const baseAmount = isAnticipation ? totalExpected : paidAmountNum;
        let interestAmount = 0;
        if (difference > 0 && isDifferenceInterest) {
          interestAmount = difference;
        }

        const { error: insertError } = await supabase.from("transactions").insert({
          user_id: user.id,
          type: transaction.type,
          amount: baseAmount,
          date: format(paymentDate, "yyyy-MM-dd"),
          description: description,
          person_id: transaction.person_id,
          income_category_id: transaction.income_category_id,
          expense_category_id: transaction.expense_category_id,
          expense_type_id: transaction.expense_type_id,
          interest_amount: interestAmount > 0 ? interestAmount : null,
          linked_scheduled_transaction_id: transaction.id,
          paid_items_details: [transaction],
        });
        if (insertError) throw insertError;

        if (transaction.frequency === 'once') {
          const { error: deleteError } = await supabase
            .from("scheduled_transactions")
            .delete()
            .eq("id", transaction.id);
          if (deleteError) throw deleteError;
        } else {
          let nextDate: Date | null = null;
          let isActive = transaction.is_active;
          let remaining = transaction.remaining_occurrences;
          const installmentsPaid = isAnticipation ? numInstallments : 1;

          if (transaction.next_execution_date) {
            const currentNext = parseISO(transaction.next_execution_date);
            if (transaction.frequency === "monthly") nextDate = addMonths(currentNext, installmentsPaid);
            else if (transaction.frequency === "weekly") nextDate = addWeeks(currentNext, installmentsPaid);
            else if (transaction.frequency === "daily") nextDate = addDays(currentNext, installmentsPaid);
            else if (transaction.frequency === "yearly") nextDate = addYears(currentNext, installmentsPaid);
          }

          if (remaining !== null) {
            remaining -= installmentsPaid;
            if (remaining <= 0) {
              isActive = false;
              nextDate = null;
            }
          }

          const { error: updateError } = await supabase
            .from("scheduled_transactions")
            .update({
              is_active: isActive,
              remaining_occurrences: remaining,
              next_execution_date: nextDate ? format(nextDate, "yyyy-MM-dd") : null,
            })
            .eq("id", transaction.id);
          if (updateError) throw updateError;
        }
      },
      onSuccess: () => {
        onSuccess();
        onClose();
      },
      errorMessage: "Erro ao registrar pagamento."
    });
  };

  return {
    paidAmount,
    setPaidAmount,
    paymentDate,
    setPaymentDate,
    isAnticipation,
    setIsAnticipation,
    installmentsToPay,
    setInstallmentsToPay,
    isDifferenceInterest,
    setIsDifferenceInterest,
    showConfirmation,
    setShowConfirmation,
    handlePreSubmit,
    handleFinalSubmit,
    paidAmountNum,
    totalExpected,
    difference,
    canAnticipate,
    isSubmitting,
    hasError,
    isSuccess,
    loadingText,
    successText,
    errorText
  };
}