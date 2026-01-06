import { useEffect } from "react";
// @ts-ignore - Ignora erro de tipo se o módulo virtual não for reconhecido pelo editor
import { useRegisterSW } from "virtual:pwa-register/react";
import { toast } from "sonner";
import { RefreshCw, AlertTriangle } from "lucide-react";

declare const __APP_VERSION__: string;

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r: any) {
      console.log("SW Registrado:", r);
    },
    onRegisterError(error: any) {
      console.log("Erro no registro do SW", error);
    },
  });

  useEffect(() => {
    if (needRefresh) {
      toast(`Nova versão disponível! (v${__APP_VERSION__})`, {
        description: "O sistema foi atualizado. Clique para carregar a nova versão.",
        icon: <RefreshCw className="h-5 w-5 animate-spin" />,
        duration: Infinity, // Mantém o toast visível até o usuário interagir
        action: {
          label: "Atualizar Agora",
          onClick: () => {
            updateServiceWorker(true);
          },
        },
        onDismiss: () => setNeedRefresh(false),
      });
    }
  }, [needRefresh, updateServiceWorker, setNeedRefresh]);

  // Verificação de versão crítica (Major Version Mismatch)
  useEffect(() => {
    const checkVersion = async () => {
      try {
        // Adiciona timestamp para evitar cache do navegador na requisição do JSON
        const response = await fetch("/version.json?t=" + Date.now());
        if (!response.ok) return;

        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) return;

        const data = await response.json();
        const serverVersion = data.version;
        const currentVersion = __APP_VERSION__;

        const [serverMajor] = serverVersion.split(".").map(Number);
        const [currentMajor] = currentVersion.split(".").map(Number);

        // Se a versão maior do servidor for superior à do cliente (ex: 2.0.0 > 1.5.0)
        if (serverMajor > currentMajor) {
          toast.error(`Atualização Crítica (v${serverVersion})`, {
            description: "Sua versão está muito desatualizada. Atualize para evitar erros.",
            icon: <AlertTriangle className="h-5 w-5 text-destructive" />,
            duration: Infinity,
            action: {
              label: "Atualizar Agora",
              onClick: () => {
                // Tenta usar o SW ou recarrega a página forçadamente
                if (needRefresh) updateServiceWorker(true);
                else window.location.reload();
              },
            },
          });
        }
      } catch (error) {
        console.error("Erro ao verificar versão:", error);
      }
    };

    checkVersion();
  }, [needRefresh, updateServiceWorker]);

  return null; // Componente sem interface visual direta (apenas Toast)
}
