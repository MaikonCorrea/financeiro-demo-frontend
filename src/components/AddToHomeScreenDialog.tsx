import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Smartphone, Share, MoreVertical, PlusSquare, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

// Android Icon
function AndroidIcon(props: React.SVGProps<SVGSVGElement>) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
            <path d="M14.5 10.5L17 8" />
            <path d="M6 12h.01" />
            <path d="M18 12h.01" />
            <path d="M7.5 10.5L5 8" />
            <path d="M12 20v-4" />
            <path d="M17.8 14.2a9 9 0 1 0-11.6 0" />
        </svg>
    );
}

// Apple Icon
function AppleIcon(props: React.SVGProps<SVGSVGElement>) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
            <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z" />
            <path d="M10 2c1 .5 2 2 2 5" />
        </svg>
    );
}

export function AddToHomeScreenDialog() {
    const [tab, setTab] = useState<"android" | "ios">("android");
    const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

    useEffect(() => {
        const handler = (e: any) => {
            e.preventDefault();
            setDeferredPrompt(e);
        };
        window.addEventListener('beforeinstallprompt', handler);
        return () => window.removeEventListener('beforeinstallprompt', handler);
    }, []);

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            setDeferredPrompt(null);
        }
    };

    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    className="w-full justify-center gap-2 border-green-500/20 text-green-600 font-bold hover:bg-green-500/10 h-11 shadow-sm dark:text-green-400 dark:hover:bg-green-900/20"
                >
                    <Smartphone className="h-5 w-5" />
                    App na Tela Inicial
                </Button>
            </DialogTrigger>
            <DialogContent className="w-[90%] max-w-md rounded-2xl md:w-full gap-6">
                <DialogHeader>
                    <DialogTitle className="text-center text-xl">Instalar Aplicativo</DialogTitle>
                    <DialogDescription className="text-center">
                        Tenha acesso rápido direto da sua tela inicial
                    </DialogDescription>
                </DialogHeader>

                {deferredPrompt && (
                    <div className="mb-2 p-4 bg-primary/5 rounded-xl border border-primary/10 animate-in fade-in slide-in-from-top-2">
                        <Button
                            onClick={handleInstallClick}
                            className="w-full h-12 text-lg font-bold gap-2 shadow-md mb-2"
                        >
                            <CheckCircle2 className="h-5 w-5" />
                            Instalar Agora
                        </Button>
                        <p className="text-xs text-center text-muted-foreground">
                            O navegador detectou que este app pode ser instalado.
                        </p>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-2 p-1 bg-muted/50 rounded-xl">
                    <button
                        onClick={() => setTab("android")}
                        className={cn(
                            "flex items-center justify-center gap-2 py-2.5 text-sm font-bold rounded-lg transition-all duration-200",
                            tab === "android"
                                ? "bg-background text-green-600 shadow-sm ring-1 ring-black/5"
                                : "text-muted-foreground hover:bg-background/50"
                        )}
                    >
                        <AndroidIcon className="h-4 w-4" />
                        Android
                    </button>
                    <button
                        onClick={() => setTab("ios")}
                        className={cn(
                            "flex items-center justify-center gap-2 py-2.5 text-sm font-bold rounded-lg transition-all duration-200",
                            tab === "ios"
                                ? "bg-background text-blue-600 shadow-sm ring-1 ring-black/5"
                                : "text-muted-foreground hover:bg-background/50"
                        )}
                    >
                        <AppleIcon className="h-4 w-4" />
                        iOS
                    </button>
                </div>

                <div className="animate-in fade-in duration-300">
                    {tab === 'android' ? (
                        <div className="space-y-4">
                            <div className="flex items-start gap-4 p-3 rounded-xl bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/20">
                                <div className="h-8 w-8 shrink-0 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center text-green-600">
                                    <MoreVertical className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-medium text-sm">1. Abra o menu</p>
                                    <p className="text-xs text-muted-foreground">No Chrome, toque nos 3 pontinhos no canto superior direito.</p>
                                </div>
                            </div>

                            <div className="flex items-start gap-4 p-3 rounded-xl bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/20">
                                <div className="h-8 w-8 shrink-0 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center text-green-600">
                                    <PlusSquare className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-medium text-sm">2. Adicione à tela</p>
                                    <p className="text-xs text-muted-foreground">Procure e toque em <strong>"Adicionar à tela inicial"</strong> ou <strong>"Instalar aplicativo"</strong>.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4 p-3 rounded-xl bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/20">
                                <div className="h-8 w-8 shrink-0 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center text-green-600">
                                    <CheckCircle2 className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-medium text-sm">3. Confirme</p>
                                    <p className="text-xs text-muted-foreground">Por fim, toque em <strong>"Adicionar"</strong> para que o ícone apareça na sua tela.</p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="flex items-start gap-4 p-3 rounded-xl bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/20">
                                <div className="h-8 w-8 shrink-0 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600">
                                    <Share className="h-4 w-4" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-medium text-sm">1. Toque em Compartilhar</p>
                                    <p className="text-xs text-muted-foreground">No Safari, toque no botão de compartilhar na barra inferior.</p>
                                </div>
                            </div>

                            <div className="flex items-start gap-4 p-3 rounded-xl bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/20">
                                <div className="h-8 w-8 shrink-0 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600">
                                    <PlusSquare className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-medium text-sm">2. Adicione à Tela de Início</p>
                                    <p className="text-xs text-muted-foreground">Role as opções e toque em <strong>"Adicionar à Tela de Início"</strong>.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4 p-3 rounded-xl bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/20">
                                <div className="h-8 w-8 shrink-0 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600">
                                    <CheckCircle2 className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-medium text-sm">3. Confirme</p>
                                    <p className="text-xs text-muted-foreground">Toque em <strong>"Adicionar"</strong> no canto superior direito para criar o atalho.</p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}