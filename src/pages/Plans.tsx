import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check, LogOut, Star, Zap, Clock, ArrowLeft, CheckCircle2, Gem, AlertTriangle, CreditCard, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { format, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { SubscriptionFeedbackModal, FeedbackType } from "@/components/SubscriptionFeedbackModal";
import { invalidateProfileCache } from "@/components/ProtectedRoute";
import { FinancialLoadingOverlay } from "@/components/FinancialLoadingOverlay";

const CANCEL_REASONS = [
  "Preço muito alto",
  "Não estou usando o suficiente",
  "Encontrei uma alternativa melhor",
  "Falta de funcionalidades",
  "Dificuldade de uso",
  "Outro motivo"
];

export default function Plans() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState<string | null>(null);
  
  const [subscription, setSubscription] = useState<{
    status: string | null;
    planType: string | null;
    expiresAt: string | null;
  }>({ status: null, planType: null, expiresAt: null });
  
  const [checkingStatus, setCheckingStatus] = useState(true);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [comment, setComment] = useState("");

  const [showFeedbackModal, setShowFeedbackModal] = useState<FeedbackType>(null);

  const fetchStatus = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("profiles")
      .select("subscription_status, plan_type, access_expires_at")
      .eq("id", user.id)
      .single();
    
    if (!error && data) {
      setSubscription({
        status: data.subscription_status,
        planType: data.plan_type,
        expiresAt: data.access_expires_at
      });
    }
    setCheckingStatus(false);
  }, [user]);

  useEffect(() => {
    if (!user) return;

    // Busca inicial
    fetchStatus();

    // Inscreve para atualizações em tempo real no perfil do usuário
    const channel = supabase
      .channel('realtime_plans_subscription')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        () => {
          fetchStatus(); // Recarrega o status assim que o banco mudar
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchStatus]);

  // Verifica se voltou do Portal do Stripe com atualização de pagamento
  useEffect(() => {
    const paymentUpdated = searchParams.get("payment_updated");
    if (paymentUpdated) {
        setShowFeedbackModal("update");
        setSearchParams((params) => {
            params.delete("payment_updated");
            return params;
        });
    }
  }, [searchParams, setSearchParams]);

  const handleStartTrial = async () => {
    if (!user) return;
    setLoading('trial');
    try {
      // Cria uma promessa que resolve em 1.5 segundos para garantir que o spinner apareça
      const minDelay = new Promise(resolve => setTimeout(resolve, 1500));

      const { error } = await supabase.rpc('start_free_trial');
      if (error) throw new Error(error.message || "Erro ao iniciar trial.");
      invalidateProfileCache(user.id);
      
      // Aguarda o tempo mínimo antes de prosseguir
      await minDelay;

      toast.success("Período de teste iniciado!");
      await fetchStatus();
      navigate("/?session_id=trial_start&type=success");
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
      toast.error("Erro", { description: errorMessage });
    } finally {
      setLoading(null);
    }
  };

  const handleSubscribe = async (planType: 'monthly' | 'quarterly' | 'yearly') => {
    if (!user) return;
    setLoading(planType);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { planType: planType, userId: user.id }
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (error) {
      toast.error("Erro ao processar assinatura.");
    } finally {
      setLoading(null);
    }
  };

  const handleUpdatePaymentMethod = async () => {
    if (!user) return;
    setLoading('portal');
    try {
      const { data, error } = await supabase.functions.invoke('create-portal-session');
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (error) {
      toast.error("Erro ao abrir portal.");
    } finally {
      setLoading(null);
    }
  };

  const handleConfirmCancellation = async () => {
    if (!user) return;
    
    if (selectedReasons.length === 0) {
      toast.error("Por favor, selecione pelo menos um motivo.");
      return;
    }

    setLoading('cancel');

    try {
      let safeComment = comment.replace(/<[^>]*>?/gm, '').trim(); 
      if (safeComment.length > 50) safeComment = safeComment.substring(0, 50);

      const finalComment = safeComment.length > 0 ? safeComment : null;

      const { error: feedbackError } = await supabase.from("cancellation_feedback").insert({
        user_id: user.id,
        reasons: selectedReasons,
        comment: finalComment
      });

      if (feedbackError) throw new Error(feedbackError.message);

      const { data, error } = await supabase.functions.invoke('cancel-subscription');

      if (error) throw new Error(error.message);
      if (data.error) throw new Error(data.error);

      // Fecha o diálogo de pesquisa e mostra o modal triste
      setCancelDialogOpen(false);
      setShowFeedbackModal('cancel');
      
      await fetchStatus();
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
      toast.error("Erro ao cancelar", { description: errorMessage });
    } finally {
      setLoading(null);
    }
  };

  const toggleReason = (reason: string) => {
    setSelectedReasons(prev => 
      prev.includes(reason) 
        ? prev.filter(r => r !== reason)
        : [...prev, reason]
    );
  };

  const showTrialCard = !checkingStatus && subscription.status === 'pending';
  
  const isCurrentPlan = (type: string) => {
    if (subscription.status === 'canceled') return false; 
    if (subscription.status === 'trial' && type === 'trial') return true;
    if (subscription.status === 'active' && subscription.planType === type) return true;
    return false;
  };

  const hasActiveSubscription = subscription.status === 'active' || subscription.status === 'trial';
  const isCanceled = subscription.status === 'canceled';

  const daysRemaining = subscription.expiresAt ? Math.max(0, differenceInDays(new Date(subscription.expiresAt), new Date())) : 0;

  const planName = subscription.planType === 'yearly' ? 'Anual' : subscription.planType === 'quarterly' ? 'Trimestral' : 'Mensal';

  const getPlanValue = (type: string | null) => {
      if (type === 'monthly') return 1;
      if (type === 'quarterly') return 2;
      if (type === 'yearly') return 3;
      return 0;
  };
  
  const currentPlanValue = getPlanValue(subscription.planType);
  
  const isUpgrade = (planType: string) => {
      if (subscription.status !== 'active') return false;
      return getPlanValue(planType) > currentPlanValue;
  };

  return (
    <>
      <div className="flex min-h-screen items-center justify-center bg-background p-4 py-8">
      <div className="w-full max-w-7xl space-y-8">
        
        <div className="flex flex-col items-center relative">
          <div className="absolute left-0 top-0 hidden md:block">
            <Button variant="ghost" onClick={() => navigate("/")} className="gap-2">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </Button>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-center">Planos e Preços</h1>
          <p className="text-muted-foreground text-center mt-2 max-w-lg">
            Escolha o melhor plano para o seu controle financeiro.
          </p>
        </div>

        {hasActiveSubscription && (
            <Card className="w-full max-w-4xl mx-auto mb-8 bg-card border-l-4 border-l-primary shadow-sm">
              <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4 w-full sm:w-auto">
                  <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <span className="font-bold text-primary text-lg">
                      {user?.email?.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="text-center sm:text-left">
                    <p className="font-medium text-lg">{user?.email}</p>
                    <div className="text-sm text-muted-foreground space-y-1">
                       <p>Status: <strong className="text-foreground">{subscription.status === 'trial' ? 'Período de Teste' : 'Assinante'}</strong></p>
                       {subscription.status === 'active' && (
                         <div className="flex items-center gap-2 justify-center sm:justify-start">
                           <p>Plano: <strong className="text-foreground">{planName}</strong></p>
                           {subscription.planType !== 'yearly' && (
                             <Button variant="link" size="sm" className="h-auto p-0 text-primary font-bold" onClick={() => document.getElementById('plans-options')?.scrollIntoView({ behavior: 'smooth' })}>
                               Fazer Upgrade
                             </Button>
                           )}
                         </div>
                       )}
                       {subscription.status === 'trial' && (
                           <div className="flex items-center gap-2 justify-center sm:justify-start">
                               <Button variant="link" size="sm" className="h-auto p-0 text-primary font-bold" onClick={() => document.getElementById('plans-options')?.scrollIntoView({ behavior: 'smooth' })}>
                                 Realizar Assinatura
                               </Button>
                           </div>
                       )}
                    </div>
                  </div>
                </div>
                
                {subscription.status === 'trial' && (
                  <div className="bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 px-6 py-3 rounded-lg border border-amber-200 dark:border-amber-800 flex flex-col items-center sm:items-end w-full sm:w-auto">
                    <span className="font-bold text-xl">{daysRemaining} dias restantes</span>
                    <span className="text-xs opacity-90">Aproveite para testar tudo!</span>
                  </div>
                )}
              </CardContent>
            </Card>
        )}

        {isCanceled && (
           <div className="bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 rounded-lg p-4 max-w-2xl mx-auto mb-8 flex items-center gap-3">
             <AlertTriangle className="h-5 w-5 text-orange-600 dark:text-orange-500" />
             <div>
               <p className="font-medium text-orange-800 dark:text-orange-200">Assinatura Cancelada</p>
               <p className="text-sm text-orange-700 dark:text-orange-300">
                 Seu acesso termina em {subscription.expiresAt ? format(new Date(subscription.expiresAt), "dd/MM/yyyy") : ''}. Reative escolhendo um plano abaixo.
               </p>
             </div>
           </div>
        )}

        <div id="plans-options" className={`grid gap-6 items-start pt-4 ${showTrialCard ? 'md:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3'}`}>
          {showTrialCard && (
            <Card className="border-border shadow-sm hover:shadow-md transition-all relative h-full flex flex-col animate-in fade-in zoom-in-95 duration-300">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2"><Clock className="h-5 w-5 text-muted-foreground" /> Teste</CardTitle>
                <CardDescription>Para conhecer.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 flex-1">
                <div className="flex items-baseline gap-1"><span className="text-3xl font-bold">Grátis</span><span className="text-muted-foreground text-xs">/7 dias</span></div>
                <ul className="space-y-3 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500" /> Acesso total</li>
                </ul>
              </CardContent>
              <CardFooter>
                <Button variant="secondary" className="w-full" onClick={handleStartTrial} disabled={loading !== null}>
                  {loading === 'trial' ? "Ativando..." : "Testar Grátis"}
                </Button>
              </CardFooter>
            </Card>
          )}

          <Card className={`h-full flex flex-col shadow-md transition-all relative ${isCurrentPlan('monthly') ? 'border-2 border-green-500 bg-green-50/10' : 'border-blue-200 dark:border-blue-800 hover:shadow-lg'} ${isUpgrade('monthly') ? 'ring-2 ring-primary ring-offset-2' : ''}`}>
            {isCurrentPlan('monthly') && <div className="absolute top-0 right-0 bg-green-500 text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> ATUAL</div>}
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2"><Zap className="h-5 w-5 text-blue-500" /> Mensal</CardTitle>
              <CardDescription>Flexibilidade total.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 flex-1">
              <div className="flex items-baseline gap-1"><span className="text-3xl font-bold">R$ 19,90</span><span className="text-muted-foreground text-sm">/mês</span></div>
              <ul className="space-y-3 text-sm"><li className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" /> Sem fidelidade</li></ul>
            </CardContent>
            <CardFooter className="mt-auto">
              <Button className={`w-full ${isCurrentPlan('monthly') ? 'bg-green-600 hover:bg-green-700 cursor-default' : 'bg-blue-600 hover:bg-blue-700'}`} onClick={() => !isCurrentPlan('monthly') && handleSubscribe('monthly')} disabled={loading !== null || isCurrentPlan('monthly')}>
                {isCurrentPlan('monthly') ? "Plano Ativo" : (loading === 'monthly' ? "..." : "Assinar Mensal")}
              </Button>
            </CardFooter>
          </Card>

          <Card className={`h-full flex flex-col shadow-md transition-all relative ${isCurrentPlan('quarterly') ? 'border-2 border-green-500 bg-green-50/10' : 'border-purple-200 dark:border-purple-800 hover:shadow-lg'} ${isUpgrade('quarterly') ? 'ring-2 ring-primary ring-offset-2' : ''}`}>
             {isCurrentPlan('quarterly') ? <div className="absolute top-0 right-0 bg-green-500 text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> ATUAL</div> : <div className="absolute top-0 right-0 bg-purple-500 text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg">16% OFF</div>}
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2"><Gem className="h-5 w-5 text-purple-500" /> Trimestral</CardTitle>
              <CardDescription>Economia inteligente.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 flex-1">
              <div className="flex items-baseline gap-1"><span className="text-3xl font-bold">R$ 49,90</span><span className="text-muted-foreground text-sm">/3 meses</span></div>
              <p className="text-xs text-purple-600 font-semibold -mt-3">Sai a R$ 16,63/mês</p>
            </CardContent>
            <CardFooter className="mt-auto">
              <Button className={`w-full ${isCurrentPlan('quarterly') ? 'bg-green-600 hover:bg-green-700 cursor-default' : 'bg-purple-600 hover:bg-purple-700'}`} onClick={() => !isCurrentPlan('quarterly') && handleSubscribe('quarterly')} disabled={loading !== null || isCurrentPlan('quarterly')}>
                {isCurrentPlan('quarterly') ? "Ativo" : (loading === 'quarterly' ? "..." : "Assinar Trimestral")}
              </Button>
            </CardFooter>
          </Card>

          <Card className={`h-full flex flex-col shadow-lg transition-all relative ${isCurrentPlan('yearly') ? 'border-2 border-green-500 bg-green-50/10' : 'border-2 border-yellow-400 dark:border-yellow-600 bg-yellow-50/10 hover:shadow-xl scale-105 z-10'} ${isUpgrade('yearly') ? 'ring-2 ring-primary ring-offset-2' : ''}`}>
            {isCurrentPlan('yearly') ? <div className="absolute top-0 right-0 bg-green-500 text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> ATUAL</div> : <div className="absolute top-0 right-0 bg-yellow-500 text-white text-xs font-bold px-3 py-1 rounded-bl-lg shadow-sm">37% OFF</div>}
            <CardHeader>
              <CardTitle className="text-2xl flex items-center gap-2"><Star className="h-6 w-6 text-yellow-500 fill-yellow-500" /> Anual</CardTitle>
              <CardDescription className="font-medium text-yellow-600 dark:text-yellow-400">Melhor Custo-Benefício!</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 flex-1">
              <div className="flex items-baseline gap-1"><span className="text-4xl font-bold">R$ 149,90</span><span className="text-muted-foreground text-sm">/ano</span></div>
              <div className="flex flex-col -mt-3 gap-1"><p className="text-sm text-green-600 font-bold">Sai a R$ 12,49/mês</p><p className="text-xs text-muted-foreground line-through">De: R$ 238,80</p></div>
            </CardContent>
            <CardFooter className="mt-auto">
              <Button className={`w-full h-12 text-base ${isCurrentPlan('yearly') ? 'bg-green-600 hover:bg-green-700 cursor-default' : 'bg-yellow-600 hover:bg-yellow-700 text-white shadow-md'}`} onClick={() => !isCurrentPlan('yearly') && handleSubscribe('yearly')} disabled={loading !== null || isCurrentPlan('yearly')}>
                {isCurrentPlan('yearly') ? "Plano Ativo" : (loading === 'yearly' ? "..." : "QUERO O PLANO ANUAL")}
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div className="flex flex-col items-center gap-4 pt-12 border-t mt-8">
           
           {hasActiveSubscription && (
             <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="link" size="sm" className="text-xs text-muted-foreground hover:text-foreground h-auto p-0 underline">
                    Gerenciar Assinatura
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Gerenciar Assinatura</DialogTitle>
                    <DialogDescription>
                      Sua assinatura está ativa e é válida até <strong>{subscription.expiresAt ? format(new Date(subscription.expiresAt), "dd/MM/yyyy") : '...'}</strong>.
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="flex flex-col gap-3 py-4">
                    <Button onClick={handleUpdatePaymentMethod} className="w-full gap-2" variant="outline" disabled={loading === 'portal'}>
                      <CreditCard className="h-4 w-4" /> 
                      {loading === 'portal' ? "Carregando..." : "Alterar Cartão de Crédito"}
                    </Button>

                    <div className="relative my-2">
                        <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
                        <div className="relative flex justify-center text-xs uppercase"><span className="bg-background px-2 text-muted-foreground">ou</span></div>
                    </div>

                    <div className="border rounded-lg p-4 bg-muted/20">
                        <h4 className="font-semibold text-sm mb-3">Pesquisa de Cancelamento</h4>
                        <p className="text-xs text-muted-foreground mb-3">Por que você deseja cancelar?</p>
                        
                        <div className="space-y-2 mb-4">
                            {CANCEL_REASONS.map((reason) => (
                                <div key={reason} className="flex items-center space-x-2">
                                    <Checkbox 
                                        id={reason} 
                                        checked={selectedReasons.includes(reason)}
                                        onCheckedChange={() => toggleReason(reason)}
                                    />
                                    <label htmlFor={reason} className="text-sm leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
                                        {reason}
                                    </label>
                                </div>
                            ))}
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="comment" className="text-xs">Outro motivo ou sugestão (Opcional)</Label>
                            <Textarea 
                                id="comment" 
                                placeholder="Conte-nos mais..." 
                                maxLength={50}
                                className="resize-none h-20 text-sm"
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                            />
                            <div className="text-[10px] text-right text-muted-foreground">
                                {comment.length}/50
                            </div>
                        </div>

                        <Button 
                            onClick={handleConfirmCancellation} 
                            className="w-full mt-4 bg-destructive text-destructive-foreground hover:bg-destructive/90" 
                            disabled={loading === 'cancel' || selectedReasons.length === 0}
                        >
                            <XCircle className="h-4 w-4 mr-2" />
                            {loading === 'cancel' ? "Cancelando..." : "Confirmar Cancelamento"}
                        </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
           )}

           <div className="flex gap-4">
             <Button variant="ghost" onClick={() => navigate("/")} className="md:hidden w-full sm:w-auto">
                Voltar para o Início
             </Button>
             <Button variant="ghost" onClick={signOut} className="gap-2 text-muted-foreground hover:text-foreground w-full sm:w-auto">
               <LogOut className="h-4 w-4" /> Sair da Conta
             </Button>
           </div>
        </div>
      </div>

      <SubscriptionFeedbackModal 
        isOpen={!!showFeedbackModal} 
        type={showFeedbackModal} 
        onClose={() => setShowFeedbackModal(null)} 
      />
      </div>
      <FinancialLoadingOverlay
        isSaving={loading === 'trial'}
        text="Ativando seu período de teste e preparando o dashboard..."
      />
    </>
  );
}