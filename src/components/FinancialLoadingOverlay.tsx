import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Loader2, CheckCircle2, XCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AnimationConfig {
  duration?: number;
  successDelay?: number;
  timingFunction?: string;
}

interface FinancialLoadingOverlayProps {
  isSaving: boolean;
  hasError?: boolean;
  isSuccess?: boolean;
  text?: string;
  successText?: string;
  errorText?: string;
  animation?: AnimationConfig;
}

export function FinancialLoadingOverlay({
  isSaving,
  hasError,
  isSuccess,
  text = "PROCESSANDO...",
  successText = "SUCESSO!",
  errorText = "ERRO!",
  animation = {},
}: FinancialLoadingOverlayProps) {
  const {
    duration = 300,
    successDelay = 2000,
    timingFunction = "ease-in-out"
  } = animation;

  const [isVisible, setIsVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (isSaving) {
      setShouldRender(true);
      const timer = setTimeout(() => setIsVisible(true), 10);
      return () => clearTimeout(timer);
    }

    if (hasError || isSuccess) {
      setShouldRender(true);
      setIsVisible(true);
      const timer = setTimeout(() => setIsVisible(false), successDelay);
      return () => clearTimeout(timer);
    }

    setIsVisible(false);
  }, [isSaving, hasError, isSuccess, successDelay]);

  useEffect(() => {
    if (!isVisible) {
      const timer = setTimeout(() => setShouldRender(false), duration);
      return () => clearTimeout(timer);
    }
  }, [isVisible, duration]);

  if (!shouldRender) return null;

  const transitionStyle = {
    transitionDuration: `${duration}ms`,
    transitionTimingFunction: timingFunction,
  };

  const animationStyle = {
    animationDuration: `${duration}ms`,
  };

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm transition-all",
        isVisible ? "opacity-100" : "opacity-0"
      )}
      style={transitionStyle}
    >
      <div
        className={cn(
          "relative flex flex-col items-center gap-4 rounded-lg bg-card p-8 shadow-lg border transition-all transform",
          isVisible ? "scale-100 translate-y-0" : "scale-95 translate-y-4",
          hasError ? "border-destructive/50 bg-destructive/5" : 
          isSuccess ? "border-green-500/50 bg-green-500/5" : "border-primary/20"
        )}
        style={transitionStyle}
      >
        {!isSaving && (
          <button
            onClick={() => setIsVisible(false)}
            className="absolute right-2 top-2 p-2 text-muted-foreground hover:text-foreground transition-colors"
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {hasError ? (
          <XCircle className="h-12 w-12 text-destructive animate-in zoom-in" style={animationStyle} />
        ) : isSuccess ? (
          <CheckCircle2 className="h-12 w-12 text-green-600 animate-in zoom-in" style={animationStyle} />
        ) : (
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
        )}
        
        <p className={cn(
          "text-lg font-semibold animate-in fade-in slide-in-from-bottom-2",
          hasError ? "text-destructive" : 
          isSuccess ? "text-green-600" : "text-foreground"
        )} style={animationStyle}>
          {hasError ? errorText : isSuccess ? successText : text}
        </p>
      </div>
    </div>,
    document.body
  );
}