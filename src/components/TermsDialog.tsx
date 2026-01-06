import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

export function TermsDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <span className="text-primary hover:underline cursor-pointer">
          Termos de Uso e Política de Privacidade
        </span>
      </DialogTrigger>
      <DialogContent className="max-w-2xl h-[80vh]">
        <DialogHeader>
          <DialogTitle>Termos de Uso - Controle Financeiro SaaS</DialogTitle>
          <DialogDescription>
            Última atualização: {new Date().toLocaleDateString()}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-full pr-4 text-sm text-muted-foreground space-y-4">
          <div className="space-y-4">
            <section>
              <h3 className="font-bold text-foreground">1. Aceitação dos Termos</h3>
              <p>
                Ao criar uma conta e utilizar o sistema "Controle Financeiro", você concorda em cumprir estes Termos de Uso. Se você não concordar com algum destes termos, não deverá utilizar o serviço.
              </p>
            </section>

            <section>
              <h3 className="font-bold text-foreground">2. Descrição do Serviço</h3>
              <p>
                O "Controle Financeiro" é uma plataforma SaaS (Software as a Service) para gestão financeira pessoal e familiar. O serviço é fornecido "como está", podendo sofrer atualizações e melhorias constantes.
              </p>
            </section>

            <section>
              <h3 className="font-bold text-foreground">3. Período de Teste e Assinatura</h3>
              <p>
                Oferecemos um período de teste gratuito de 7 dias. Após este período, o acesso continuado requer a contratação de um plano de assinatura. A falta de pagamento após o período de teste poderá resultar na suspensão do acesso.
              </p>
            </section>

            {/* NOVA SEÇÃO ADICIONADA */}
            <section>
              <h3 className="font-bold text-foreground">4. Inatividade e Exclusão de Dados</h3>
              <p>
                Para garantir a segurança e a eficiência do sistema, contas que permanecerem inativas (sem login) por um período superior a <strong>3 (três) meses</strong> poderão ser automaticamente excluídas, juntamente com todos os dados financeiros associados, sem possibilidade de recuperação. Recomendamos o acesso regular à plataforma.
              </p>
            </section>

            <section>
              <h3 className="font-bold text-foreground">5. Responsabilidades do Usuário</h3>
              <p>
                Você é responsável por manter a confidencialidade de sua senha e conta. Você concorda em não utilizar o serviço para fins ilegais ou não autorizados. Todos os dados financeiros inseridos são de sua inteira responsabilidade.
              </p>
            </section>

            <section>
              <h3 className="font-bold text-foreground">6. Privacidade e Dados</h3>
              <p>
                Respeitamos a sua privacidade. Seus dados financeiros são armazenados de forma segura e não são compartilhados com terceiros para fins comerciais sem seu consentimento explícito. O administrador do sistema tem acesso técnico aos dados para fins de suporte e manutenção.
              </p>
            </section>

            <section>
              <h3 className="font-bold text-foreground">7. Cancelamento</h3>
              <p>
                Você pode cancelar sua conta a qualquer momento. O cancelamento interrompe cobranças futuras, mas não garante reembolso de períodos já pagos, exceto conforme exigido por lei.
              </p>
            </section>
            
            <section>
              <h3 className="font-bold text-foreground">8. Limitação de Responsabilidade</h3>
              <p>
                Em nenhuma circunstância o "Controle Financeiro" será responsável por quaisquer danos diretos, indiretos, incidentais ou consequenciais resultantes do uso ou da incapacidade de usar o serviço.
              </p>
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}