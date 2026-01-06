import { useLocation, Link, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { Ghost, Home, ArrowLeft } from "lucide-react";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    console.error(
      "404 Error: Rota não encontrada:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      
      {/* Container com animação de entrada (usando tailwindcss-animate) */}
      <div className="space-y-6 animate-in fade-in zoom-in duration-500 max-w-md mx-auto">
        
        {/* Ícone e Título com Gradiente */}
        <div className="flex flex-col items-center justify-center space-y-4">
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-muted">
            <Ghost className="h-12 w-12 text-muted-foreground" />
          </div>
          
          <h1 className="text-7xl font-extrabold tracking-tighter text-primary">
            404
          </h1>
          
          <h2 className="text-2xl font-semibold tracking-tight">
            Página não encontrada
          </h2>
          
          <p className="text-muted-foreground text-sm leading-relaxed">
            Desculpe! Parece que algo se perdeu no ciberespaço. A página que procuras 
            (<span className="font-mono text-primary/80">{location.pathname}</span>) 
            não existe ou foi removida.
          </p>
        </div>

        {/* Botões de Ação */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center pt-4">
          
          {/* Botão Voltar (Histórico) */}
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>

          {/* Botão Ir para Home (Principal) */}
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 transition-colors"
          >
            <Home className="h-4 w-4" />
            Ir para o Início
          </Link>
        </div>
      </div>
      
      {/* Rodapé discreto */}
      <div className="absolute bottom-4 text-xs text-muted-foreground">
        Erro 404 | User Experience Team
      </div>
    </div>
  );
};

export default NotFound;