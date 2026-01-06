import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

// Cache simples em memória para evitar requisições repetidas durante a navegação
let profileCache: Record<string, any> = {};

// Função para invalidar o cache, a ser chamada em locais onde o perfil é alterado (ex: upgrade de plano)
export const invalidateProfileCache = (userId?: string) => {
  if (userId) delete profileCache[userId];
  else profileCache = {}; // Limpa todo o cache se nenhum id for fornecido
};

// Adicionei a prop 'ignoreSubscription'
export function ProtectedRoute({ 
  children, 
  adminOnly = false,
  ignoreSubscription = false 
}: { 
  children: React.ReactNode, 
  adminOnly?: boolean,
  ignoreSubscription?: boolean 
}) {
  const { user, loading: authLoading } = useAuth();
  const [isAllowed, setIsAllowed] = useState<boolean | null>(null);
  const location = useLocation();

  useEffect(() => {
    const checkAccess = async () => {
      if (!user) {
        setIsAllowed(false);
        return;
      }

      // Se a rota ignora assinatura (ex: /plans), liberamos logo após checar o user
      if (ignoreSubscription && !adminOnly) {
        setIsAllowed(true);
        return;
      }

      let profile = profileCache[user.id];

      if (!profile) {
        const { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();

        if (data) {
          profile = data;
          profileCache[user.id] = data;
        }
      }

      if (!profile) {
        // Se der erro 500 ou não achar perfil, bloqueia
        setIsAllowed(false);
        return;
      }

      if (adminOnly) {
        setIsAllowed(profile.role === "admin");
        return;
      }

      if (profile.role === "admin") {
        setIsAllowed(true);
        return;
      }

      const isBlocked = profile.subscription_status === "blocked";
      const isPending = profile.subscription_status === "pending";
      const hasExpiration = profile.access_expires_at;
      const isExpired = hasExpiration ? new Date(profile.access_expires_at) < new Date() : true;

      if (isBlocked || isPending || isExpired) {
        setIsAllowed(false);
      } else {
        setIsAllowed(true);
      }
    };

    if (!authLoading) {
      checkAccess();
    }
  }, [user, authLoading, adminOnly, ignoreSubscription]);

  if (authLoading || isAllowed === null) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!isAllowed) {
    if (adminOnly) return <Navigate to="/" replace />;
    
    // Se a rota atual JÁ É /plans, não redireciona para ela mesma (evita loop)
    if (location.pathname === "/plans") {
        return <>{children}</>;
    }
    
    return <Navigate to="/plans" replace />;
  }

  return <>{children}</>;
}
