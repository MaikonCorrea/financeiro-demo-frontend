import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";

export interface CreditCardFormData {
  name: string;
  payment_day: string;
  closing_days: string;
  color: string;
  expense_type_name: string;
  credit_limit: string;
}

export function useCreditCardForm() {
  const { user } = useAuth();
  const [formData, setFormData] = useState<CreditCardFormData>({
    name: "",
    payment_day: "10",
    closing_days: "",
    color: "#3b82f6",
    expense_type_name: "",
    credit_limit: ""
  });
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});

  const handleBlur = (field: string) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
  };

  const isFormValid = () => {
    const day = parseInt(formData.payment_day);
    return formData.name.trim() !== "" && !isNaN(day) && day >= 1 && day <= 31;
  };

  const resetForm = () => {
    setFormData({
      name: "",
      payment_day: "10",
      closing_days: "",
      color: "#3b82f6",
      expense_type_name: "",
      credit_limit: ""
    });
    setTouchedFields({});
  };

  const saveCard = async () => {
    if (!user) throw new Error("Usuário não autenticado");
    if (!isFormValid()) {
      throw new Error("Dados inválidos");
    }

    let paymentDay = parseInt(formData.payment_day);
    if (isNaN(paymentDay) || paymentDay < 1) paymentDay = 1;
    if (paymentDay > 31) paymentDay = 31;
    const closingDays = parseInt(formData.closing_days) || 0;

    const { data: category, error: catError } = await supabase
      .from("expense_categories")
      .insert({
        user_id: user.id,
        name: formData.name,
        is_credit_card: true,
        payment_day: paymentDay,
        closing_days: closingDays,
        color: formData.color,
      })
      .select()
      .single();

    if (catError) throw catError;

    await supabase.from("expense_types").insert({
      user_id: user.id,
      category_id: category.id,
      name: formData.expense_type_name.trim() || "Compras Gerais",
    });

    const limitAmount =
      parseFloat(formData.credit_limit.replace(/[^\d,]/g, "").replace(",", ".")) || 0;
    
    if (limitAmount > 0) {
      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();

      await supabase.from("budgets").insert({
        user_id: user.id,
        expense_category_id: category.id,
        limit_amount: limitAmount,
        month: currentMonth,
        year: currentYear,
        alert_threshold: 80,
      });
    }
    
    window.dispatchEvent(new CustomEvent('expense_categories_updated'));
  };

  return {
    formData,
    setFormData,
    touchedFields,
    handleBlur,
    isFormValid,
    saveCard,
    resetForm
  };
}