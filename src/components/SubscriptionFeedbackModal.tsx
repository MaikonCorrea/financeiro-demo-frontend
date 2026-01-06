import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PartyPopper, HeartCrack, CreditCard, Sparkles, Rocket } from "lucide-react"; // Adicionei Sparkles
import { cn } from "@/lib/utils";

// Adicionado 'upgrade'
export type FeedbackType = "success" | "cancel" | "update" | "upgrade" | "trial_start" | null;

interface SubscriptionFeedbackModalProps {
  type: FeedbackType;
  isOpen: boolean;
  onClose: () => void;
}

export function SubscriptionFeedbackModal({ type, isOpen, onClose }: SubscriptionFeedbackModalProps) {
  if (!type) return null;

  const config = {
  
    success: {
      icon: PartyPopper,
      color: "text-green-500",
      bgColor: "bg-green-100 dark:bg-green-900/30",
      title: "Parabéns! Você é Premium!",
      description: "Sua assinatura foi ativada com sucesso. Aproveite todos os recursos ilimitados agora mesmo!",
      buttonText: "Começar Agora",
      buttonVariant: "default" as const,
    },

    trial_start: {
      icon: Rocket,
      color: "text-purple-500",
      bgColor: "bg-purple-100 dark:bg-purple-900/30",
      title: "Período de Teste Iniciado!",
      description: "Você tem 7 dias de acesso total a todas as funcionalidades Premium. Aproveite para organizar suas finanças!",
      buttonText: "Vamos lá!",
      buttonVariant: "default" as const,
    },

    upgrade: {
      icon: Sparkles,
      color: "text-purple-500",
      bgColor: "bg-purple-100 dark:bg-purple-900/30",
      title: "Plano Atualizado!",
      description: "Sua mudança de plano foi confirmada. Seu novo ciclo de faturamento e benefícios já estão ativos.",
      buttonText: "Continuar",
      buttonVariant: "default" as const,
    },

    update: {
      icon: CreditCard,
      color: "text-blue-500",
      bgColor: "bg-blue-100 dark:bg-blue-900/30",
      title: "Dados Atualizados!",
      description: "Suas informações de pagamento foram alteradas com sucesso.",
      buttonText: "Continuar",
      buttonVariant: "default" as const,
    },

    cancel: {
      icon: HeartCrack,
      color: "text-orange-500",
      bgColor: "bg-orange-100 dark:bg-orange-900/30",
      title: "Assinatura Cancelada",
      description: "Sua assinatura foi cancelada. Esperamos vê-lo de volta em breve.",
      buttonText: "Entendi",
      buttonVariant: "outline" as const,
    },
  };

  const current = config[type];
  const Icon = current.icon;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md text-center flex flex-col items-center gap-6">
        <DialogHeader className="flex flex-col items-center gap-4">
          <div className={cn("p-4 rounded-full", current.bgColor)}>
            <Icon className={cn("h-10 w-10", current.color)} />
          </div>
          <DialogTitle className="text-2xl font-bold text-center">
            {current.title}
          </DialogTitle>
          <DialogDescription className="text-center text-base">
            {current.description}
          </DialogDescription>
        </DialogHeader>
        
        <DialogFooter className="w-full sm:justify-center">
          <Button 
            onClick={onClose} 
            className="w-full sm:w-auto min-w-[150px]" 
            variant={current.buttonVariant}
          >
            {current.buttonText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}