import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ReactNode } from "react";

interface OnboardingAlertProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  actionText: string;
  onAction: () => void;
}

export function OnboardingAlert({
  isOpen,
  onOpenChange,
  title,
  children,
  actionText,
  onAction,
}: OnboardingAlertProps) {
  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent className="w-[calc(100%-20px)] sm:max-w-md rounded-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-left leading-relaxed pt-2 space-y-3 text-sm">
              {children}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex sm:justify-between gap-2 sm:gap-0 pt-2">
          <AlertDialogCancel 
            onClick={() => onOpenChange(false)} 
            className="w-full sm:w-auto"
          >
            Voltar
          </AlertDialogCancel>
          <AlertDialogAction
            className="w-full sm:w-auto"
            onClick={onAction}
          >
            {actionText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
