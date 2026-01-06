import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: any }>;
  resendEmail: (email: string) => Promise<{ error: any }>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// CONFIGURAÇÃO DE SEGURANÇA
// Defina aqui o tempo para deslogar. 
// Para teste rápido (1 min): 1 * 60 * 1000
// Para produção (6 horas): 6 * 60 * 60 * 1000
const INACTIVITY_TIMEOUT = 6 * 60 * 60 * 1000; 

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // 1. Monitoramento de Sessão Inicial e Mudanças do Supabase
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  // 2. Lógica de Auto-Logout por Inatividade (Frontend)
  useEffect(() => {
    if (!user) return;

    const updateActivity = () => {
      localStorage.setItem("last_activity_timestamp", Date.now().toString());
    };

    const checkInactivity = () => {
      const lastActivity = Number(localStorage.getItem("last_activity_timestamp"));
      const now = Date.now();

      if (lastActivity && (now - lastActivity > INACTIVITY_TIMEOUT)) {
        handleAutoLogout();
      }
    };

    const handleAutoLogout = async () => {
      await signOut();
      toast.warning("Sessão expirada por inatividade. Por favor, faça login novamente.");
    };

    // Registra atividade inicial
    updateActivity();

    // Eventos que indicam que o usuário está ativo
    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    events.forEach(event => window.addEventListener(event, updateActivity));

    // Verifica a inatividade a cada 1 minuto (ou 10s se estiver testando o timer curto)
    const intervalId = setInterval(checkInactivity, 60000);

    return () => {
      events.forEach(event => window.removeEventListener(event, updateActivity));
      clearInterval(intervalId);
    };
  }, [user, navigate]); // Recria se o usuário mudar

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    if (!error) {
      localStorage.setItem("last_activity_timestamp", Date.now().toString());
      navigate("/");
    }
    
    return { error };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const redirectUrl = `${window.location.origin}/`;
    
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: fullName,
          terms_accepted_at: new Date().toISOString(),
        },
      },
    });

    return { error };
  };

  const resendEmail = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
      },
    });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem("last_activity_timestamp");
    navigate("/auth");
  };

  const resetPassword = async (email: string) => {
    // CORREÇÃO: Aponta para a rota correta (/reset-password)
    const redirectUrl = `${window.location.origin}/reset-password`;
    
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectUrl,
    });

    return { error };
  };

  return (
    <AuthContext.Provider value={{ user, session, signIn, signUp, signOut, resetPassword, resendEmail, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}