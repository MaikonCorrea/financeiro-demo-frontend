import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

interface ExpenseCategory {
  id: string;
  name: string;
  is_credit_card?: boolean;
}

export function useCreditCardValidation(expenseCategories: ExpenseCategory[]) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const navigate = useNavigate();

  const checkAndNavigate = useCallback((onSuccess?: () => void) => {
    const hasCreditCardCategory = expenseCategories.some(cat => cat.is_credit_card);
    
    if (hasCreditCardCategory) {
      navigate("/cartoes-de-credito");
      if (onSuccess) onSuccess();
    } else {
      setIsModalOpen(true);
    }
  }, [expenseCategories, navigate]);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  return { isModalOpen, closeModal, checkAndNavigate };
}
