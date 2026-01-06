import { useState, useCallback } from "react";
import { toast } from "sonner";

interface ActionOptions<T> {
  action: () => Promise<T>;
  onSuccess?: (result: T) => void;
  onError?: (error: any) => void;
  successMessage?: string;
  errorMessage?: string;
  loadingText?: string;
  successText?: string;
  errorText?: string;
}

export function useFinancialAction() {
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [loadingText, setLoadingText] = useState("PROCESSANDO...");
  const [successText, setSuccessText] = useState("SUCESSO!");
  const [errorText, setErrorText] = useState("ERRO!");

  const execute = useCallback(async <T,>({
    action,
    onSuccess,
    onError,
    successMessage,
    errorMessage = "Ocorreu um erro.",
    loadingText: customLoadingText,
    successText: customSuccessText,
    errorText: customErrorText,
  }: ActionOptions<T>) => {
    setIsLoading(true);
    setHasError(false);
    setIsSuccess(false);
    if (customLoadingText) setLoadingText(customLoadingText);
    setSuccessText(customSuccessText || "SUCESSO!");
    setErrorText(customErrorText || "ERRO!");

    const minDelayPromise = new Promise((resolve) => setTimeout(resolve, 1000));

    try {
      const [result] = await Promise.all([action(), minDelayPromise]);

      setIsLoading(false);
      setIsSuccess(true);

      // Aguarda o tempo de exibição do overlay de sucesso
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Após a animação, executa o callback e reseta o estado
      if (successMessage) toast.success(successMessage);
      if (onSuccess) onSuccess(result);
      setIsSuccess(false);

    } catch (error) {
      console.error(error);
      await minDelayPromise;
      setIsLoading(false);
      setHasError(true);

      if (errorMessage) toast.error(errorMessage);
      if (onError) onError(error);

      // Após a animação de erro, reseta o estado
      setTimeout(() => {
        setHasError(false);
      }, 2000);
    }
  }, []);

  return {
    isLoading,
    hasError,
    isSuccess,
    loadingText,
    successText,
    errorText,
    execute,
    setIsLoading,
    setHasError,
    setIsSuccess,
    setLoadingText
  };
}