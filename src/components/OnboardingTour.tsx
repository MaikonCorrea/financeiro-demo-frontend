import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  X, ArrowRight, CreditCard, Settings,
  LayoutDashboard, AlertTriangle, Lightbulb, Calendar,
  PiggyBank, TrendingUp, TrendingDown,
  Trash,
  CheckCircle2,
  FileText,
  ShoppingCart,
  Users,
  EyeOff,
  Sparkles
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";

interface TourStep {
  title: string;
  description: string;
  icon: React.ReactNode;
  actionLabel?: string;
  action?: () => void;
}

export function OnboardingTour() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [steps, setSteps] = useState<TourStep[]>([]);

  const [counts, setCounts] = useState({ people: 0, income_categories: 0, expense_categories: 0 });

  const checkData = useCallback(async () => {
    if (!user) return;
    const [p, ic, ec] = await Promise.all([
      supabase.from("people").select("id", { count: 'exact', head: true }).eq("user_id", user.id),
      supabase.from("income_categories").select("id", { count: 'exact', head: true }).eq("user_id", user.id),
      supabase.from("expense_categories").select("id", { count: 'exact', head: true }).eq("user_id", user.id)
    ]);
    setCounts({ people: p.count || 0, income_categories: ic.count || 0, expense_categories: ec.count || 0 });
  }, [user]);

  const buildSteps = useCallback(() => {
    const path = location.pathname;
    const tab = searchParams.get("tab");
    let newSteps: TourStep[] = [];

    // --- DASHBOARD ---
    if (path === "/") {
      newSteps = [
        {
          title: "Seu Dashboard 📊",
          description: "Aqui você tem a visão real do seu dinheiro. O 'Saldo Projetado' considera suas receitas e despesas agendadas do mês, tudo de forma automática para facilitar seu dia a dia.",
          icon: <LayoutDashboard className="h-7 w-7 text-primary" />
        },
        {
          title: "Modo Foco (Privacidade) 👁️",
          description: "Precisa mostrar seu dashboard para alguém mas não quer exibir os valores? Use o Modo Foco! Ele esconde todos os saldos e valores, permitindo que você se concentre na estrutura das suas finanças com privacidade.",
          icon: <EyeOff className="h-7 w-7 text-gray-500" />
        },
        {
          title: "Lançamentos de Cartão 💳",
          description: "Use o novo botão 'Cartão de Crédito' para registrar suas compras parceladas de forma rápida e organizada, mantendo suas faturas sempre em dia.",
          icon: <CreditCard className="h-7 w-7 text-blue-500" />
        },
        {
          title: "Histórico de Cartões 📄",
          description: "Na seção 'Meus Cartões', clicando no cartao desejado você é direcionado para os registros do seu cartão de crédito. Além disso, você pode registrar o pagamento ali mesmo.",
          icon: <FileText className="h-7 w-7 text-primary" />
        },
        {
          title: "Limite do Cartão de Crédito 💰",
          description: "Para visualizar o limite disponível do seu cartão aqui no Dashboard, basta criar um 'Orçamento' para a categoria do seu cartão. O sistema calculará o limite restante automaticamente.",
          icon: <PiggyBank className="h-7 w-7 text-pink-500" />
        },
        {
          title: "Alerta de Contas ⚠️",
          description: "Você recebe alertas de contas a vencer e vencidas no Dashboard, podendo visualizar contas a vencer em até 7 dias, tudo no mesmo lugar!",
          icon: <AlertTriangle className="h-7 w-7 text-primary" />
        },
        {
          title: "Novidades e Melhorias ✨",
          description: "Estamos sempre evoluindo! Fique de olho para conferir as melhorias e novas funcionalidades que preparamos para facilitar sua gestão financeira.",
          icon: <Sparkles className="h-7 w-7 text-amber-500" />
        }
      ];
    }
    // --- ENTRADAS ---
    else if (path === "/income") {
      if (counts.people === 0 || counts.income_categories === 0) {
        newSteps = [{
          title: "Faltam Dados! ⚠️",
          description: "Para registrar ganhos, primeiro precisa cadastrar a Pessoa e as Categorias de Receita nas Configurações.",
          icon: <AlertTriangle className="h-7 w-7 text-amber-500" />,
          actionLabel: "Configurar Agora",
          action: () => navigate("/settings?tab=people")
        }];
      } else {
        newSteps = [
          {
            title: "Lançando Ganhos 💰",
            description: "Registre aqui salários e rendas extras. Use as Categorias de Receita para saber qual a sua principal fonte de receita no mês.",
            icon: <TrendingUp className="h-7 w-7 text-green-500" />
          },
          {
            title: "Receitas Recorrentes 🗓️",
            description: "Recebe seu salário ou aluguel todo mês? no menu de 'Agendamentos', você pode agendar uma receita recorrente. O sistema adicionará o valor automaticamente na data certa, simplificando seu controle.",
            icon: <Calendar className="h-7 w-7 text-blue-500" />
          }
        ];
      }
    }
    // --- SAÍDAS ---
    else if (path === "/expenses") {
      if (counts.people === 0 || counts.expense_categories === 0) {
        newSteps = [{
          title: "Ação Necessária! ⚠️",
          description: "Para registrar um gasto, você precisa primeiro cadastrar Categorias de Despesa e Tipos de Despesas.",
          icon: <AlertTriangle className="h-7 w-7 text-red-500" />,
          actionLabel: "Ir para Configurações",
          action: () => navigate("/settings?tab=expense-categories")
        }];
      } else {
        newSteps = [
          {
            title: "Controle de Saídas 💸",
            description: "Registre aqui apenas gastos à vista (Débito/Pix). Para compras no Cartão de Crédito, use a seção 'Cartão de Crédito' no menu, que organiza suas parcelas e faturas de forma dedicada.",
            icon: <TrendingDown className="h-7 w-7 text-red-500" />
          },
          {
            title: "Controle total💡",
            description: "Categorize seus gastos detalhadamente (ex: Moradia, Transporte, Saúde) para que os gráficos mostrem exatamente para onde seu dinheiro está indo e onde você pode economizar.",
            icon: <Lightbulb className="h-7 w-7 text-amber-500" />
          },
          {
            title: "Juros? 💸",
            description: "Pagou juros ou multa? Ao dar baixa em uma conta com valor maior que o previsto, o sistema permite registrar a diferença como juros. Isso ajuda a visualizar o impacto real dessas taxas no seu orçamento.",
            icon: <TrendingDown className="h-7 w-7 text-red-600" />
          }
        ];
      }
    }
    // --- AGENDAMENTOS ---
    else if (path === "/scheduled") {
      newSteps = [
        {
          title: "Contas Fixas 📅",
          description: "Automatize seu mês! Agende aqui 'Aluguel', 'Internet' e outros gastos fixos. O sistema avisa quando o vencimento chegar, ajudando você a controlar suas despesas e evitar juros.",
          icon: <Calendar className="h-7 w-7 text-blue-500" />
        },
        {
          title: "Entradas Programadas 💰",
          description: "Visualize também suas receitas futuras! Agora você pode acompanhar seus agendamentos de entrada, garantindo previsão total do seu fluxo de caixa.",
          icon: <TrendingUp className="h-7 w-7 text-green-500" />
        },
        {
          title: "Pagamento ✅",
          description: "Registre o pagamento de qualquer conta, mesmo antes do vencimento. Isso inclui as faturas do seu cartão de crédito, para manter tudo centralizado.",
          icon: <CheckCircle2 className="h-7 w-7 text-green-500" />
        },
        {
          title: "Antecipação 📅",
          description: "Tem um financiamento? Use a função de pagamento para antecipar as últimas parcelas. O sistema organiza tudo para você.",
          icon: <Calendar className="h-7 w-7 text-green-500" />
        },
        {
          title: "Exclusão 🗑️",
          description: "Se precisar remover um agendamento, você pode excluí-lo. Para contas parceladas, o sistema perguntará se deseja apagar apenas esta parcela ou todas as próximas.",
          icon: <Trash className="h-7 w-7 text-red-500" />
        },
      ];
    }
    // --- ORÇAMENTOS ---
    else if (path === "/budgets") {
      newSteps = [{
        title: "Defina Seus Limites 🎯",
        description: "Crie orçamentos para suas categorias de despesa. Para cartões de crédito, o valor definido aqui aparecerá como o 'Limite Disponível' no seu Dashboard, ajudando a controlar os gastos da fatura.",
        icon: <PiggyBank className="h-7 w-7 text-pink-500" />
      }];
    }
    // --- LANÇAMENTO DE CARTÃO (NOVA PÁGINA) ---
    else if (path === "/cartoes-de-credito") {
      newSteps = [
        {
          title: "Suas Compras no Cartão 🛍️",
          description: "Este é o lugar para registrar todas as suas compras no cartão de crédito. Informe o valor, o número de parcelas e pronto!",
          icon: <ShoppingCart className="h-7 w-7 text-primary" />
        }, {
          title: "Organização Automática 🗓️",
          description: "Cada compra vira um agendamento. Você pode acompanhar os pagamentos futuros na tela de 'Agendamentos' e o total da fatura no seu Dashboard.",
          icon: <Calendar className="h-7 w-7 text-blue-500" />
        }];
    }
    // --- CONFIGURAÇÕES ---
    else if (path === "/settings") {
      if (tab === "people") {
        newSteps = [{
          title: "Pessoas 👥",
          description: "Cadastre as 'Pessoas' (ou contas) que movimentam dinheiro, como 'Eu', 'Cônjuge' ou 'Conta Conjunta'. Isso é essencial para saber quem gastou ou recebeu em cada transação.",
          icon: <Users className="h-7 w-7 text-blue-500" />
        }];
      } else if (tab === "income") {
        newSteps = [{
          title: "Categorias de Receitas 💰",
          description: "Crie suas fontes de renda, como 'Salário', 'Vendas' ou 'Investimentos'. Organizar suas receitas por categoria é o primeiro passo para entender de onde seu dinheiro vem.",
          icon: <TrendingUp className="h-7 w-7 text-green-500" />
        }];
      } else if (tab === "expense-categories") {
        newSteps = [{
          title: "Categorias de Despesas 🛍️",
          description: "Crie as grandes áreas dos seus gastos, como 'Moradia' ou 'Lazer'. Para cartões, crie uma categoria (ex: 'Cartão Visa') e marque a opção 'É Cartão de Crédito' para que o sistema gere faturas automáticas.",
          icon: <TrendingDown className="h-7 w-7 text-red-500" />
        }];
      } else if (tab === "expense-types") {
        newSteps = [{
          title: "Tipos de Despesas 🛒",
          description: "Detalhe seus gastos criando 'Tipos de Despesas' dentro de cada 'Categoria de Despesas'. Ex: na categoria 'Moradia', crie os tipos 'Aluguel', 'Energia' e 'Água'. Isso permite uma análise muito mais precisa nos relatórios.",
          icon: <ShoppingCart className="h-7 w-7 text-primary" />
        }];
      } else {
        newSteps = [{
          title: "A Base de Tudo ⚙️",
          description: "Este é o coração do sistema. Você cadastra quantas 'Pessoas' quiser, depois as 'Categorias de Receita' e seus 'Tipos de Despesas'. Essa estrutura é a base para todos os relatórios e para a organização do seu dinheiro.",
          icon: <Settings className="h-7 w-7 text-blue-500" />
        }];
      }
    }

    setSteps(newSteps);
    if (newSteps.length > 0) {
      setCurrentStep(0);
      setIsOpen(true);
    }
  }, [location.pathname, searchParams, counts, navigate]);

  useEffect(() => { checkData(); }, [checkData, location.pathname]);

 useEffect(() => {
    // O tour agora é iniciado apenas por um evento global.
    // Isso é disparado pelo modal de boas-vindas no Dashboard ou pelo botão "Como funciona?" no Layout.
    const handleStartTour = () => buildSteps();
    window.addEventListener("start-onboarding-tour", handleStartTour);
    return () => window.removeEventListener("start-onboarding-tour", handleStartTour);
  }, [buildSteps]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) setCurrentStep(currentStep + 1);
    else completeTour();
  };

  const completeTour = () => {
    // A lógica de "não mostrar novamente" agora é centralizada no modal de boas-vindas do Dashboard.
    setIsOpen(false);
  };

  if (!isOpen || steps.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-500">
      <Card className="relative w-full max-w-[450px] p-6 sm:p-8 shadow-2xl border-4 border-primary/20 bg-card mb-[132px] sm:mb-0">
        <Button variant="ghost" size="icon" className="absolute right-2 top-2 text-muted-foreground rounded-full" onClick={completeTour}>
          <X className="h-5 w-5" />
        </Button>
        <div className="flex flex-col gap-5">
          <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center self-center shadow-inner border border-primary/10">
            {steps[currentStep].icon}
          </div>
          <div className="space-y-3 text-center">
            <h3 className="text-xl sm:text-2xl font-black tracking-tight leading-tight">{steps[currentStep].title}</h3>
            <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">{steps[currentStep].description}</p>
          </div>
          <div className="flex justify-center gap-2">
            {steps.map((_, i) => (
              <div key={i} className={cn("h-1.5 rounded-full transition-all duration-300", i === currentStep ? "w-8 bg-primary" : "w-2 bg-primary/20")} />
            ))}
          </div>
          <div className="flex flex-col gap-3 mt-2">
            {steps[currentStep].action ? (
              <Button onClick={() => { steps[currentStep].action?.(); completeTour(); }} className="w-full h-12 text-lg font-bold bg-amber-600 hover:bg-amber-700 shadow-md">
                {steps[currentStep].actionLabel}
              </Button>
            ) : (
              <Button onClick={handleNext} className="w-full h-12 text-lg font-bold gap-2 shadow-lg">
                {currentStep === steps.length - 1 ? "Entendi!" : "Próxima dica"}
                {currentStep < steps.length - 1 && <ArrowRight className="h-5 w-5" />}
              </Button>
            )}
          </div>
        </div>
        <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[15px] border-l-transparent border-r-[15px] border-r-transparent border-t-[15px] border-t-card" />
      </Card>
    </div>
  );
}