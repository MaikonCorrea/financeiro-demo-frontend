import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { BellRing, PartyPopper } from "lucide-react";
import { differenceInDays } from "date-fns";

// Definição do tipo para o Anúncio
interface Announcement {
  id: string;
  title: string;
  message: string;
  created_at: string;
  type?: 'welcome' | 'general';
}

// Definição do tipo para o Perfil (substituindo o any)
interface ProfileData {
  last_seen_announcement_at: string | null;
  subscription_status: string | null;
  created_at: string;
}

export function AnnouncementModal() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  useEffect(() => {
    if (user) {
      checkStatusWithRetry(0);
    }
  }, [user]);

  const checkStatusWithRetry = async (attempt: number) => {
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("last_seen_announcement_at, subscription_status, created_at")
        .eq("id", user!.id)
        .maybeSingle();

      if ((!profile || error) && attempt < 3) {
        setTimeout(() => checkStatusWithRetry(attempt + 1), 1000);
        return;
      }

      if (profile) {
        processAnnouncements(profile);
      }
    } catch (err) {
      console.error("[AnnouncementModal] Erro:", err);
    }
  };

  // Agora 'profile' está tipado corretamente como ProfileData
  const processAnnouncements = async (profile: ProfileData) => {
    const lastSeenStr = profile.last_seen_announcement_at;
    const lastSeenDate = lastSeenStr ? new Date(lastSeenStr) : null;

    // Verifica se é uma data "dummy" (inicializada como ano 2000 pelo sistema ao criar plano).
    // Se for ano 2000 ou 2001, consideramos que o usuário NÃO viu um aviso real ainda.
    const isDummyDate = lastSeenDate && lastSeenDate.getFullYear() <= 2001;

    // Lógica de boas-vindas desabilitada para evitar conflito com o fluxo do Dashboard.
    // O Dashboard.tsx agora controla a exibição do modal de trial e do convite para o tour.
    // Esta seção agora cuidará apenas de anúncios gerais do sistema.


    // --- 3. LÓGICA DE AVISOS DO SISTEMA ---
    const { data: latestAnnouncement, error } = await supabase
      .from("system_announcements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !latestAnnouncement) return;

    // Se for data dummy (2000), usamos epoch 0 para comparação, garantindo que veja anúncios novos
    const validLastSeenDate = (!isDummyDate && lastSeenDate) ? lastSeenDate : new Date(0);
    const announcementDate = new Date(latestAnnouncement.created_at);
    const userCreatedAt = new Date(profile.created_at || new Date());

    if (announcementDate > validLastSeenDate && announcementDate > userCreatedAt) {
      setAnnouncement({
        ...latestAnnouncement,
        type: 'general'
      });
      setOpen(true);
    }
  };

  const handleClose = async () => {
    setOpen(false);
    if (!user) return;

    // Atualiza para a data e hora ATUAL (2025). 
    // Na próxima verificação, isDummyDate será false e hasSeenRealAnnouncement será true.
    try {
      await supabase
        .from("profiles")
        .update({ last_seen_announcement_at: new Date().toISOString() })
        .eq("id", user.id);
    } catch (err) {
      console.error("Erro ao atualizar status:", err);
    }
  };

  if (!announcement) return null;

  const isWelcome = announcement.type === 'welcome';

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent className="w-[calc(100%-20px)] sm:w-full sm:max-w-[500px] max-h-[85vh] overflow-hidden rounded-lg p-4 sm:p-6 flex flex-col gap-4">

        <DialogHeader className="shrink-0 text-left">
          <div className="flex items-center gap-3 mb-1">
            <div className={`p-2 rounded-full shrink-0 ${isWelcome ? 'bg-green-100 dark:bg-green-900/30' : 'bg-primary/10'}`}>
              {isWelcome ? (
                <PartyPopper className={`h-5 w-5 sm:h-6 sm:w-6 ${isWelcome ? 'text-green-600 dark:text-green-400' : 'text-primary'}`} />
              ) : (
                <BellRing className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
              )}
            </div>
            <DialogTitle className="text-lg sm:text-xl font-bold leading-tight">
              {isWelcome ? announcement.title : "Novidades & Avisos"}
            </DialogTitle>
          </div>

          <DialogDescription className="hidden">
            {isWelcome ? "Mensagem de boas-vindas do sistema." : "Aviso importante do sistema sobre atualizações ou manutenção."}
          </DialogDescription>

          {!isWelcome && (
            <h3 className="text-base sm:text-lg font-semibold text-foreground mt-2 leading-tight">
              {announcement.title}
            </h3>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0 pr-1">
          <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
            {announcement.message}
          </div>
        </div>

        <DialogFooter className="shrink-0 sm:justify-end">
          <Button onClick={handleClose} className={`w-full sm:w-auto h-10 ${isWelcome ? 'bg-green-600 hover:bg-green-700' : ''}`}>
            {isWelcome ? "Começar a usar!" : "Entendi, obrigado!"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}