import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BellRing, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { NotificationSettings } from "@/integrations/supabase/types";

interface NotificationConsentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NotificationConsentModal({ open, onOpenChange }: NotificationConsentModalProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState<"accept" | "deny" | null>(null);

  const handleResponse = async (accept: boolean) => {
    if (!user) return;

    setLoading(accept ? "accept" : "deny");

    let permission: NotificationPermission = "default";
    if (accept) {
      try {
        permission = await Notification.requestPermission();
      } catch (error) {
        console.error("Erro ao solicitar permissão de notificação:", error);
        toast.error("Não foi possível solicitar permissão para notificações.");
        permission = "denied";
      }
    }

    const pushEnabled = permission === "granted";

    const newSettings: NotificationSettings = {
      push_enabled: pushEnabled,
      alerts: {
        upcoming_bills: pushEnabled,
        inactivity_reminder: pushEnabled,
      },
    };

    const { error } = await supabase
      .from("profiles")
      .update({
        preferences_set: true,
        notification_settings: newSettings,
      })
      .eq("id", user.id);

    setLoading(null);

    if (error) {
      toast.error("Erro ao salvar suas preferências.");
    } else {
      if (pushEnabled) {
        try {
          if ("serviceWorker" in navigator) {
            const registration = await navigator.serviceWorker.ready;
            // Certifique-se de definir VITE_VAPID_PUBLIC_KEY no seu arquivo .env
            const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;

            if (vapidPublicKey) {
              const subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: vapidPublicKey,
              });

              const { error: insertError } = await supabase.from("push_subscriptions").insert({
                user_id: user.id,
                subscription: subscription.toJSON(),
              });

              if (insertError) throw insertError;
            } else {
              console.warn("VITE_VAPID_PUBLIC_KEY não encontrada.");
              toast.error("Chave VAPID não configurada no arquivo .env");
            }
          }
        } catch (error: any) {
          console.error("Erro ao registrar Push:", error);
          toast.error("Erro ao registrar notificação: " + (error.message || "Erro desconhecido"));
        }

        toast.success("Ótimo! Manteremos você informado.");
      } else if (accept && permission === "denied") {
        toast.warning("Permissão negada.", {
          description: "Para receber notificações, você precisará habilitá-las nas configurações do seu navegador.",
        });
      }
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rou">
        <DialogHeader className="text-center items-center">
          <div className="p-3 bg-primary/10 rounded-full w-fit mb-2">
            <BellRing className="h-6 w-6 text-primary" />
          </div>
          <DialogTitle>Receber Lembretes?</DialogTitle>
          <DialogDescription className="pt-2">
            Gostaria de receber notificações sobre contas a vencer e lembretes para manter seus registros em dia?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col sm:flex-col sm:space-x-0 gap-2">
          <Button onClick={() => handleResponse(true)} disabled={!!loading}>
            {loading === "accept" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aceitar e Receber"}
          </Button>
          <Button variant="outline" onClick={() => handleResponse(false)} disabled={!!loading}>
            {loading === "deny" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Agora não"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}