import { Component, ErrorInfo, ReactNode, useState, useEffect, useRef } from "react";
import { Link, useLocation, useSearchParams, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Settings,
  LogOut,
  Menu,
  Wallet,
  Calendar,
  PiggyBank,
  Shield,
  Clock,
  Infinity as InfinityIcon,
  HelpCircle,
  Crown,
  Zap,
  Gem,
  Star,
  RefreshCw,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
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
import { ThemeToggle } from "./ThemeToggle";
import { AnnouncementModal } from "./AnnouncementModal";
import { SubscriptionFeedbackModal, FeedbackType } from "./SubscriptionFeedbackModal";
import { OnboardingTour } from "./OnboardingTour";
import { format, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AddToHomeScreenDialog } from "./AddToHomeScreenDialog";
import { useCreditCardValidation } from "@/hooks/useCreditCardValidation";
import { OnboardingAlert } from "./modals/OnboardingAlert";
import { toast } from "sonner";
import { NotificationConsentModal } from "./modals/NotificationConsentModal";
import { ConfirmationDialog } from "./modals/ConfirmationDialog";
import { UpdatePrompt } from "@/components/UpdatePrompt";
// @ts-ignore
import { useRegisterSW } from "virtual:pwa-register/react";

declare const __APP_VERSION__: string;
declare const __APP_BUILD_DATE__: string;

interface ExpenseCategory {
  id: string;
  name: string;
  is_credit_card?: boolean;
}

interface ExpenseType {
  id: string;
  category_id: string;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(_: Error) {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Layout Error Boundary caught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[400px] p-6 text-center space-y-4 animate-in fade-in zoom-in duration-300">
          <div className="p-4 rounded-full bg-red-100 dark:bg-red-900/20 mb-2">
            <Shield className="h-10 w-10 text-red-600 dark:text-red-400" />
          </div>
          <h2 className="text-xl font-bold">Algo deu errado</h2>
          <p className="text-muted-foreground max-w-md">
            Ocorreu um erro ao processar os dados (provavelmente uma data inválida).
          </p>
          <Button 
            onClick={() => window.location.reload()}
            variant="outline"
          >
            Recarregar Página
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}

export function Layout({ children }: { children: ReactNode }) {
  const { signOut, user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    const saved = localStorage.getItem("sidebar-collapsed");
    return saved ? JSON.parse(saved) : false;
  });
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [expirationDate, setExpirationDate] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState<string | null>(null);
  const [planType, setPlanType] = useState<string | null>(null);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([]);

  const [isPwaInstalled, setIsPwaInstalled] = useState(false);

  const { 
    isModalOpen: isCreditCardModalOpen, 
    closeModal: closeCreditCardModal, 
    checkAndNavigate: checkCreditCardAndNavigate 
  } = useCreditCardValidation(expenseCategories, expenseTypes);

  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [feedbackType, setFeedbackType] = useState<FeedbackType>(null);

  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const {
    needRefresh: [needRefresh],
  } = useRegisterSW({
    onRegistered(r: any) {
      if (r) swRegistrationRef.current = r;
    },
  });

  // Centraliza a versão e data. Para mudar manualmente, substitua __APP_VERSION__ por uma string, ex: "1.0.5"
  const appVersion = __APP_VERSION__;
  const appBuildDate = __APP_BUILD_DATE__;

  const triggerTour = () => {
    window.dispatchEvent(new CustomEvent("start-onboarding-tour"));
  };

  useEffect(() => {
    localStorage.setItem("sidebar-collapsed", JSON.stringify(isCollapsed));
  }, [isCollapsed]);

  useEffect(() => {
    const checkPwaStatus = () => {
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
      const isIosPwa = (window.navigator as any).standalone === true;
      setIsPwaInstalled(isStandalone || isIosPwa);
    };

    checkPwaStatus();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleChange = (e: MediaQueryListEvent) => setIsPwaInstalled(e.matches);
    mediaQuery.addEventListener('change', handleChange);

    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    const paymentUpdated = searchParams.get("payment_updated");
    const type = searchParams.get("type");

    // Ignora 'trial_start' pois ele é tratado especificamente no Dashboard.tsx
    if (sessionId && sessionId !== 'trial_start') {
      setFeedbackType(type === 'upgrade' ? "upgrade" : "success");
      setSearchParams((params) => {
        params.delete("session_id");
        params.delete("type");
        return params;
      });
    } else if (paymentUpdated) {
      setFeedbackType("update");
      setSearchParams((params) => {
        params.delete("payment_updated");
        return params;
      });
    }
  }, [searchParams, setSearchParams]);
  
  useEffect(() => {
    let notificationTimeout: ReturnType<typeof setTimeout>;

    if (user) {
      supabase.from("profiles")
        .select("role, access_expires_at, full_name, subscription_status, plan_type, preferences_set")
        .eq("id", user.id)
        .single()
        .then(({ data }) => {
          if (data) {
            if (data.role === 'admin') setIsAdmin(true);
            setExpirationDate(data.access_expires_at);
            setFullName(data.full_name || "");
            setSubscriptionStatus(data.subscription_status);
            setPlanType(data.plan_type);
            if (data.preferences_set === false) {
              notificationTimeout = setTimeout(() => {
                setShowNotificationModal(true);
              }, 90000);
            }
          }
        });

      const fetchInitialData = async () => {
        const [categoriesResult, typesResult] = await Promise.all([
          supabase
          .from("expense_categories")
          .select("id, name, is_credit_card")
          .eq("user_id", user.id),
          supabase
          .from("expense_types")
          .select("id, category_id")
          .eq("user_id", user.id)
        ]);

        if (categoriesResult.data) setExpenseCategories(categoriesResult.data);
        if (typesResult.data) setExpenseTypes(typesResult.data);
        setIsLoading(false);
      };

      fetchInitialData();

      const handleDataUpdate = () => {
        fetchInitialData();
      };
      window.addEventListener('expense_categories_updated', handleDataUpdate);

      const categoriesChannel = supabase
        .channel('layout-expense-categories-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'expense_categories', filter: `user_id=eq.${user.id}` },
          () => {
            supabase
              .from("expense_categories")
              .select("id, name, is_credit_card")
              .eq("user_id", user.id)
              .then(({ data, error }) => {
                if (data && !error) {
                  setExpenseCategories(data);
                }
              });
          }
        )
        .subscribe();

      const typesChannel = supabase
        .channel('layout-expense-types-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'expense_types', filter: `user_id=eq.${user.id}` },
          () => {
            supabase
              .from("expense_types")
              .select("id, category_id")
              .eq("user_id", user.id)
              .then(({ data, error }) => {
                if (data && !error) {
                  setExpenseTypes(data);
                }
              });
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(categoriesChannel);
        supabase.removeChannel(typesChannel);
        window.removeEventListener('expense_categories_updated', handleDataUpdate);
        if (notificationTimeout) clearTimeout(notificationTimeout);
      };
    } else {
      setIsLoading(false);
    }
  }, [user]);

  const firstName = fullName ? fullName.split(" ")[0] : "Visitante";

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/income", label: "Entradas", icon: TrendingUp },
    { href: "/expenses", label: "Saídas", icon: TrendingDown },
    { href: "/cartoes-de-credito", label: "Cartão de Crédito", icon: CreditCard },
    { href: "/scheduled", label: "Agendamentos", icon: Calendar },
    { href: "/budgets", label: "Orçamentos", icon: PiggyBank },
    { href: "/settings", label: "Configurações", icon: Settings },
  ];

  if (isAdmin) {
    navItems.push({ href: "/admin", label: "Painel Admin", icon: Shield });
  }

  const UserGreeting = () => (
    <div className="px-4 py-3 mb-2 flex items-center gap-1.5 bg-muted/30 border-b">
      <span className="text-sm text-muted-foreground font-medium">Bem-vindo(a),</span>
      <span className="text-sm font-bold truncate text-primary" title={fullName}>
        {firstName}
      </span>
    </div>
  );

  const NavContent = ({ onItemClick }: { onItemClick?: () => void }) => (
    <div className="flex flex-col gap-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = location.pathname === item.href;

        if (item.href === "/cartoes-de-credito") {
          return (
            <Button
              key={item.href}
              variant={isActive ? "secondary" : "ghost"}
              className={cn(
                "h-11",
                isCollapsed ? "w-full justify-center px-0" : "w-full justify-start gap-3",
                isActive &&
                  "bg-primary/10 text-primary hover:bg-primary/20 font-bold"
              )}
              title={isCollapsed ? item.label : undefined}
              onClick={() => {
                if (isLoading) return;
                if (onItemClick) onItemClick();
                checkCreditCardAndNavigate(() => {
                  navigate("/cartoes-de-credito");
                });
              }}
            >
              <Icon className="h-5 w-5" />
              {!isCollapsed && item.label}
            </Button>
          );
        }

        return (
          <Link key={item.href} to={item.href} onClick={onItemClick} className="w-full">
            <Button
              variant={isActive ? "secondary" : "ghost"}
              className={cn(
                "h-11",
                isCollapsed ? "w-full justify-center px-0" : "w-full justify-start gap-3",
                isActive && "bg-primary/10 text-primary hover:bg-primary/20 font-bold"
              )}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon className="h-5 w-5" />
              {!isCollapsed && item.label}
            </Button>
          </Link>
        );
      })}

      <div className={cn("mt-4 flex flex-col gap-1", isCollapsed ? "items-center px-0" : "px-2 items-center")}>
        {!isCollapsed && <span className="text-xs text-muted-foreground">Receba ajuda em cada tela</span>}
        <Button
          variant="outline"
          className={cn("border-primary/20 text-primary font-bold hover:bg-primary/10 h-12 shadow-sm", isCollapsed ? "w-10 h-10 justify-center px-0 rounded-full" : "w-full justify-center gap-3")}
          onClick={() => {
            if (onItemClick) onItemClick();
            triggerTour();
          }}
          title={isCollapsed ? "Como funciona?" : undefined}
        >
          <HelpCircle className={cn("animate-pulse", isCollapsed ? "h-5 w-5" : "h-7 w-7")} />
          {!isCollapsed && "Como funciona?"}
        </Button>
      </div>
    </div>
  );

  const SubscriptionStatus = () => {
    if (isAdmin || !expirationDate) return null;
    const date = new Date(expirationDate);
    const now = new Date();
    const daysLeft = differenceInDays(date, now);
    const isLifetime = daysLeft > 18000;

    const isTrial = subscriptionStatus === 'trial';
    const isActive = subscriptionStatus === 'active';
    const isCanceled = subscriptionStatus === 'canceled';

    // Barra de progresso para Trial (7 dias base)
    const planName = planType === 'yearly' ? 'Anual' : planType === 'quarterly' ? 'Trimestral' : 'Mensal';
    const PlanIcon =
      planType === 'yearly' ? Star :
        planType === 'quarterly' ? Gem :
          planType === 'monthly' ? Zap :
            Crown; // Fallback
    const totalTrialDays = 7;
    const trialProgress = isTrial
      ? Math.min(100, Math.max(0, ((totalTrialDays - Math.max(0, daysLeft)) / totalTrialDays) * 100))
      : 0;

    return (
      <div className="px-2 py-2 mb-2">
        <Link to="/plans">
          <div className={cn(
            "rounded-lg border p-3 text-xs shadow-sm transition-all duration-200 cursor-pointer group relative overflow-hidden bg-card hover:bg-accent/50",
            isTrial && "bg-amber-50/50 border-amber-200 dark:bg-amber-950/10 dark:border-amber-800",
            isCanceled && "bg-red-50/50 border-red-200 dark:bg-red-950/10 dark:border-red-800",
            isActive && !isLifetime && {
              'bg-blue-50/50 border-blue-200 dark:bg-blue-950/10 dark:border-blue-800': planType === 'monthly',
              'bg-purple-50/50 border-purple-200 dark:bg-purple-950/10 dark:border-purple-800': planType === 'quarterly',
              'bg-yellow-50/50 border-yellow-400 dark:bg-yellow-950/10 dark:border-yellow-600': planType === 'yearly',
            }
          )}>

            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 font-semibold">
                {isLifetime ? (
                  <InfinityIcon className="h-3.5 w-3.5 text-primary" />
                ) : isTrial ? (
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                ) : isActive ? (
                  <PlanIcon className={cn(
                    "h-3.5 w-3.5",
                    planType === 'yearly' ? "text-yellow-500 fill-yellow-500" :
                      planType === 'quarterly' ? "text-purple-500" :
                        planType === 'monthly' ? "text-blue-500" :
                          "text-green-600" // Fallback
                  )} />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-red-600" />
                )}

                <span className={cn(
                  "capitalize",
                  isTrial && "text-amber-700 dark:text-amber-500",
                  isActive && {
                    'text-blue-700 dark:text-blue-500': planType === 'monthly',
                    'text-purple-700 dark:text-purple-500': planType === 'quarterly',
                    'text-yellow-700 dark:text-yellow-500': planType === 'yearly',
                  },
                  isCanceled && "text-red-700 dark:text-red-500",
                  !isTrial && !isActive && !isCanceled && "text-foreground"
                )}>
                  {isLifetime ? "Vitalício" :
                    isTrial ? "Período de Teste" :
                      isActive ? `Plano ${planName}` :
                        isCanceled ? "Cancelado" : "Expirado"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              {isTrial ? (
                <>
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Expira em:</span>
                    <span className="font-bold text-amber-600">{Math.max(0, daysLeft)} dias</span>
                  </div>
                  <div className="h-1.5 w-full bg-amber-100 dark:bg-amber-950/30 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 transition-all duration-500" style={{ width: `${trialProgress}%` }} />
                  </div>
                  <p className="text-[10px] text-center text-muted-foreground mt-1">Assine para manter o acesso</p>
                </>
              ) : (
                <div className="flex flex-col">
                  <span className="text-[10px] text-muted-foreground">
                    {isCanceled ? "Acesso disponível até:" : isLifetime ? "Acesso total liberado" : "Renovação prevista:"}
                  </span>
                  {!isLifetime && (
                    <span className={cn("font-bold text-sm", isCanceled ? "text-red-600" : "text-foreground")}>
                      {format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                    </span>
                  )}
                  {isCanceled && (
                    <span className="text-[10px] text-red-500 mt-1 font-medium block text-center border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800 rounded px-1 py-0.5">Reativar Assinatura</span>
                  )}
                </div>
              )}
            </div>

          </div>
        </Link>
      </div>
    );
  };

  const handleManualUpdateCheck = async () => {
    if (!swRegistrationRef.current) {
      toast.info("Verificação indisponível ou sistema offline.");
      return;
    }
    
    try {
      await swRegistrationRef.current.update();
      toast.success("Verificação concluída!");
    } catch (error) {
      console.error("Erro ao verificar atualizações:", error);
      toast.error("Erro ao verificar atualizações.");
    }
  };

  return (
    <div className="flex min-h-screen bg-background">
      <UpdatePrompt />
      <aside className={cn("hidden border-r bg-card md:flex md:flex-col sticky top-0 h-screen transition-all duration-300", isCollapsed ? "w-[70px]" : "w-64")}>
        <div className="flex h-full flex-col">
          <div className={cn("flex items-center border-b shrink-0 transition-all", isCollapsed ? "flex-col justify-center gap-2 py-4 h-auto" : "h-16 justify-between px-4")}>
            <Link to="/" className="flex items-center gap-2">
              <Wallet className="h-6 w-6 text-primary" />
              {!isCollapsed && <span className="text-lg font-semibold tracking-tight">Mk System</span>}
            </Link>
            <div className={cn("flex items-center", isCollapsed ? "flex-col gap-3" : "gap-1")}>
              <ThemeToggle />
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={() => setIsCollapsed(!isCollapsed)}>
                {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          {!isCollapsed && <UserGreeting />}
          <nav className={cn("flex-1 space-y-2 pb-4 overflow-y-auto overflow-x-hidden", isCollapsed ? "px-2 mt-4" : "px-4")}>
            <NavContent />
          </nav>
          <div className={cn("border-t mt-auto shrink-0", isCollapsed ? "p-2 flex flex-col gap-2 items-center" : "p-4")}>
            {!isCollapsed ? (
              <>
                <SubscriptionStatus />
                <Button
                  variant="outline"
                  className="w-full justify-start gap-3 border-transparent text-muted-foreground hover:bg-muted mb-2 h-auto py-2 relative"
                  onClick={handleManualUpdateCheck}
                >
                  <RefreshCw className={cn("h-5 w-5 shrink-0", needRefresh && "animate-spin text-primary")} />
                  {needRefresh && (
                    <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-background animate-pulse" />
                  )}
                  <div className="flex flex-col items-start text-left leading-tight">
                    <span>Verificar Atualizações</span>
                    <span className="text-[10px] opacity-70">
                      v{appVersion} • {format(new Date(appBuildDate), "dd/MM HH:mm")}
                    </span>
                  </div>
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start gap-3 border-transparent text-destructive/80 hover:bg-destructive/10"
                  onClick={() => setShowLogoutDialog(true)}
                >
                  <LogOut className="h-5 w-5" />
                  Sair
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="icon" className="text-muted-foreground hover:bg-muted relative" onClick={handleManualUpdateCheck} title="Verificar Atualizações">
                  <RefreshCw className={cn("h-5 w-5 shrink-0", needRefresh && "animate-spin text-primary")} />
                  {needRefresh && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-background animate-pulse" />}
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive/80 hover:bg-destructive/10" onClick={() => setShowLogoutDialog(true)} title="Sair">
                  <LogOut className="h-5 w-5" />
                </Button>
              </>
            )}
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-16 items-center justify-between border-b bg-card px-4 md:hidden">
          <Link to="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <Wallet className="h-6 w-6 text-primary" />
            <span className="text-lg font-semibold">Mk System</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="link" size="icon" className="relative text-muted-foreground hover:text-muted-foreground transition-transform hover:scale-110 hover:no-underline">
                  <Menu className="h-6 w-6" />
                  {needRefresh && (
                    <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-background animate-pulse" />
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0">
                <SheetTitle className="hidden">Menu Principal</SheetTitle>
                <SheetDescription className="hidden">Navegação do sistema</SheetDescription>
                <div className="flex h-full flex-col">
                  <div className="flex h-16 items-center justify-between border-b px-4">
                    <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2">
                      <Wallet className="h-6 w-6 text-primary" />
                      <span className="text-lg font-semibold">Mk System</span>
                    </Link>
                  </div>
                  <UserGreeting />
                  <nav className="flex-1 space-y-2 px-4 pb-4 overflow-y-auto">
                    <NavContent onItemClick={() => setOpen(false)} />
                  </nav>
                  <div className="p-4 border-t mt-auto">
                    {!isPwaInstalled && (
                      <div className="mb-4">
                        <AddToHomeScreenDialog />
                      </div>
                    )}
                    <SubscriptionStatus />
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-3 border-transparent text-muted-foreground hover:bg-muted mb-2 h-auto py-2 relative"
                      onClick={() => {
                        handleManualUpdateCheck();
                        setOpen(false);
                      }}
                    >
                      <RefreshCw className={cn("h-5 w-5 shrink-0", needRefresh && "animate-spin text-primary")} />
                      {needRefresh && (
                        <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-background animate-pulse" />
                      )}
                      <div className="flex flex-col items-start text-left leading-tight">
                        <span>Verificar Atualizações</span>
                        <span className="text-[10px] opacity-70">
                          v{appVersion} • {format(new Date(appBuildDate), "dd/MM HH:mm")}
                        </span>
                      </div>
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-3 border-transparent text-destructive/80"
                      onClick={() => { setOpen(false); setShowLogoutDialog(true); }}
                    >
                      <LogOut className="h-5 w-5" />
                      Sair
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-4 md:p-8 relative pb-24 md:pb-8">
          <ErrorBoundary>
            {children}
          </ErrorBoundary>

          {/* Floating Action Button para Ajuda (Apenas Mobile) */}
          <Button
            onClick={triggerTour}
            size="icon"
            className="fixed bottom-[80px] right-6 h-14 w-14 rounded-full shadow-2xl md:hidden z-50 bg-primary text-primary-foreground hover:scale-110 active:scale-95 transition-transform animate-pulse"
            title="Precisa de Ajuda?"
          >
            <HelpCircle className="h-7 w-7" />
          </Button>
        </main>
      </div>

      {/* Bottom Nav para Mobile - Acesso rápido ao Dashboard e seções principais */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t z-50 px-2 pb-safe shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]">
        <div className="flex justify-around items-center h-16">
          {/* Filtramos apenas os 5 itens mais importantes para não poluir a barra */}
          {navItems.filter(item => ["Dashboard", "Entradas", "Saídas", "Cartão de Crédito", "Configurações"].includes(item.label)).map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.href;

            if (item.href === "/cartoes-de-credito") {
              return (
                <button
                  key={item.href}
                  onClick={() => checkCreditCardAndNavigate(() => navigate("/cartoes-de-credito"))}
                  className={cn(
                    "flex flex-col items-center justify-center flex-1 gap-1 transition-colors",
                    isActive ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  <Icon className={cn("h-5 w-5", isActive && "animate-in zoom-in-75")} />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </button>
              );
            }

            return (
              <Link
                key={item.href}
                to={item.href}
                className={cn(
                  "flex flex-col items-center justify-center flex-1 gap-1 transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", isActive && "animate-in zoom-in-75")} />
                <span className="text-[10px] font-medium">
                  {item.label === "Dashboard" ? "Início" : item.label === "Configurações" ? "Ajustes" : item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <ConfirmationDialog
        isOpen={showLogoutDialog}
        onOpenChange={setShowLogoutDialog}
        title="Sair do sistema?"
        description="Será necessário realizar login novamente para acessar seus dados."
        onConfirm={signOut}
        confirmText="Sair"
        variant="destructive"
      />

      <OnboardingTour />

            <NotificationConsentModal
              open={showNotificationModal}
              onOpenChange={setShowNotificationModal}
            />

            <SubscriptionFeedbackModal isOpen={!!feedbackType} type={feedbackType} onClose={() => {
              setFeedbackType(null);
              window.dispatchEvent(new CustomEvent('subscription-feedback-closed'));
            }} />

            <AnnouncementModal />

      <OnboardingAlert
        isOpen={isCreditCardModalOpen}
        onOpenChange={closeCreditCardModal}
        title="Configurar Cartão de Crédito"
        actionText="Configurar Agora"
        onAction={() => {
          closeCreditCardModal();
          navigate("/cartoes-de-credito?tab=cards&add=true");
        }}
      >
        <div className="space-y-4">
          <p>Para acessar a área de cartões de crédito, é necessário configurar pelo menos um cartão primeiro.</p>
          <p className="text-sm text-muted-foreground mt-2">Clique no botão abaixo para ir para a tela de configuração e adicionar seu primeiro cartão.</p>
        </div>
      </OnboardingAlert>
    </div>
  );
}