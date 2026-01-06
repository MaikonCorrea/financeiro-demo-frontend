import { ScheduledTransactionForm } from "@/components/ScheduledTransactionForm";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CreditCard } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

export function CreditCardEntryPage() {
    const navigate = useNavigate();

    const handleSuccess = () => {
        toast.success("Lançamento no cartão criado com sucesso!", {
            description: "Acompanhe os próximos pagamentos na tela de Agendamentos.",
        });
        navigate("/");
    };

    const handleCancel = () => {
        navigate(-1);
    };

    return (
        <div className="flex justify-center items-start sm:items-center min-h-full p-2 sm:p-4">
            <Card className="w-full max-w-2xl">
                <CardHeader className="text-center sm:text-left">
                    <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-3">
                        <div className="p-3 bg-primary/10 rounded-full">
                            <CreditCard className="h-6 w-6 text-primary" />
                        </div>
                        <div className="flex flex-col">
                            <CardTitle className="text-xl sm:text-2xl">Cartão de Crédito</CardTitle>
                            <CardDescription>
                                Registre suas compras parceladas ou à vista no Cartão de Crédito. O sistema cuidará de agendar os pagamentos futuros na fatura.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <ScheduledTransactionForm mode="credit-card" onSuccess={handleSuccess} onCancel={handleCancel} />
                </CardContent>
            </Card>
        </div>
    );
}