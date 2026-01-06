import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import Stripe from 'https://esm.sh/stripe@11.1.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// 1. Configuração das Variáveis de Ambiente
const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY_TEST') ?? Deno.env.get('STRIPE_SECRET_KEY');
const stripeWebhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET_TEST') ?? Deno.env.get('STRIPE_WEBHOOK_SECRET');
const supabaseUrl = Deno.env.get('MY_SUPABASE_URL') ?? Deno.env.get('SUPABASE_URL');
const supabaseServiceRoleKey = Deno.env.get('MY_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

if (!stripeSecretKey || !stripeWebhookSecret || !supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error('Variáveis de ambiente críticas não foram definidas.');
}

const stripe = new Stripe(stripeSecretKey, {
  apiVersion: '2022-11-15',
  httpClient: Stripe.createFetchHttpClient(),
})

const cryptoProvider = Stripe.createSubtleCryptoProvider()

serve(async (req: Request) => {
  try {
    const signature = req.headers.get('Stripe-Signature')
    const body = await req.text()

    const event = await stripe.webhooks.constructEventAsync(
      body,
      signature!,
      stripeWebhookSecret,
      undefined,
      cryptoProvider
    )

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey)

    // ----------------------------------------------------------------------
    // EVENTO A: Pagamento Aprovado (Nova Assinatura ou Renovação)
    // ----------------------------------------------------------------------
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object
      const { userId, planType } = session.metadata!

      const newSubscriptionId = session.subscription as string
      const customerId = session.customer as string

      console.log(`💰 Pagamento recebido! Usuário: ${userId}`)

      // === [LÓGICA ANTI-DUPLICIDADE] ===
      if (customerId && newSubscriptionId) {
        try {
          const subscriptions = await stripe.subscriptions.list({
            customer: customerId,
            status: 'active'
          });

          for (const sub of subscriptions.data) {
            if (sub.id !== newSubscriptionId) {
              console.log(`⚠️ Cancelando assinatura antiga (Upgrade/Troca): ${sub.id}`);
              await stripe.subscriptions.del(sub.id);
            }
          }
        } catch (err) {
          console.error('Nota: Limpeza de assinaturas antigas ignorada (erro ou não necessária).', err);
        }
      }

      // === [ATUALIZAÇÃO DO BANCO] ===
      const { data: currentProfile } = await supabaseAdmin
        .from('profiles')
        .select('access_expires_at, plan_type, subscription_status')
        .eq('id', userId)
        .single()

      const now = new Date()
      let baseDate = now

      if (currentProfile?.access_expires_at) {
        const currentExpiresAt = new Date(currentProfile.access_expires_at)
        const isTrial = currentProfile.plan_type === 'trial' || currentProfile.subscription_status === 'trial';
        const isBlocked = currentProfile.subscription_status === 'blocked';

        if (currentExpiresAt > now && !isTrial && !isBlocked) {
          console.log('➕ Cliente pagante, ativo e não bloqueado. Somando período.')
          baseDate = currentExpiresAt
        } else {
          console.log('🔄 Reiniciando contagem a partir de hoje (Trial, Bloqueado ou Vencido).')
          baseDate = now
        }
      }

      const newExpiresAt = new Date(baseDate)
      if (planType === 'monthly') newExpiresAt.setMonth(newExpiresAt.getMonth() + 1)
      else if (planType === 'quarterly') newExpiresAt.setMonth(newExpiresAt.getMonth() + 3)
      else if (planType === 'yearly') newExpiresAt.setFullYear(newExpiresAt.getFullYear() + 1)

      await supabaseAdmin.from('profiles').update({
        subscription_status: 'active',
        plan_type: planType,
        access_expires_at: newExpiresAt.toISOString(),
        stripe_customer_id: customerId,
      }).eq('id', userId)

      console.log('✅ Assinatura ativada/renovada com sucesso.')
    }

    // ----------------------------------------------------------------------
    // EVENTO B: Assinatura Deletada (Cancelamento Definitivo)
    // ----------------------------------------------------------------------
    else if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object;
      const customerId = subscription.customer as string;

      // === [PROTEÇÃO: IGNORAR SE HOUVER NOVA ASSINATURA ATIVA] ===
      let hasActiveSubscription = false;
      try {
        const activeSubscriptions = await stripe.subscriptions.list({
          customer: customerId,
          status: 'active',
          limit: 1
        });
        if (activeSubscriptions.data.length > 0) hasActiveSubscription = true;
      } catch (error) {
        console.error('Erro ao verificar assinaturas ativas:', error);
      }

      if (hasActiveSubscription) {
        console.log(`🛡️ Cancelamento ignorado (Upgrade detectado): Cliente mantém plano ativo.`);
        return new Response(JSON.stringify({ received: true, ignored: true }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // --- LÓGICA DE CANCELAMENTO COM TEMPO RESTANTE ---
      let periodEnd: Date | null = null;

      // Tenta obter a data final do período atual (mesmo que deletada)
      if (subscription.items?.data?.[0]?.current_period_end) {
        periodEnd = new Date(subscription.items.data[0].current_period_end * 1000);
      } else if (subscription.current_period_end) {
        periodEnd = new Date(subscription.current_period_end * 1000);
      } else if (subscription.ended_at) {
        periodEnd = new Date(subscription.ended_at * 1000);
      }

      const now = new Date();
      const msRemaining = periodEnd ? periodEnd.getTime() - now.getTime() : 0;
      const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));

      console.log(`🔴 Assinatura CANCELADA (Deleted): ${customerId}. Tempo restante: ${daysRemaining} dias. Acesso até: ${periodEnd?.toISOString() ?? 'Imediato'}`);

      const { error } = await supabaseAdmin
        .from('profiles')
        .update({
          subscription_status: 'canceled',
          // Mantemos o plan_type para garantir acesso até o fim do período se houver tempo
          access_expires_at: periodEnd ? periodEnd.toISOString() : new Date().toISOString()
        })
        .eq('stripe_customer_id', customerId)

      if (error) console.error('Erro ao cancelar perfil:', error)
    }

    // ----------------------------------------------------------------------
    // EVENTO C: Atualização (Cancelamento Agendado)
    // EVENTO C: Atualização (Cancelamento Agendado ou Reativação)
    // ----------------------------------------------------------------------
    else if (event.type === 'customer.subscription.updated') {
      const subscription = event.data.object;
      const customerId = subscription.customer as string;

      // Verifica se o usuário agendou o cancelamento
      if (subscription.cancel_at_period_end) {

        // --- CORREÇÃO: Validação Segura de Data ---
        let periodEnd: Date | null = null;

        if (subscription.current_period_end) {
          periodEnd = new Date(subscription.current_period_end * 1000);
        } else if (subscription.cancel_at) {
          periodEnd = new Date(subscription.cancel_at * 1000);
        }

        // Verifica se a data é válida antes de usar .toISOString()
        if (periodEnd && !isNaN(periodEnd.getTime())) {
          const now = new Date();
          const msRemaining = periodEnd.getTime() - now.getTime();
          const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));

          console.log(`🔴 Assinatura CANCELADA: ${customerId}. Tempo restante: ${daysRemaining} dias. Acesso até: ${periodEnd.toISOString()}`);

          const { error } = await supabaseAdmin
            .from('profiles')
            .update({
              subscription_status: 'canceled',
              access_expires_at: periodEnd.toISOString()
            })
            .eq('stripe_customer_id', customerId);

          if (error) console.error('Erro ao registrar cancelamento agendado:', error);

        } else {
          // Fallback caso a data venha quebrada (apenas loga, não quebra o webhook)
          console.log(`⚠️ Cancelamento Agendado recebido para ${customerId}, mas data de fim não pôde ser lida. Status não alterado.`);
        }
      }
      // CASO: Reativação (Usuário desistiu de cancelar) ou Renovação Automática
      else if (!subscription.cancel_at_period_end && subscription.status === 'active') {
        console.log(`🟢 Assinatura REATIVADA/ATUALIZADA: ${customerId}`);

        const { error } = await supabaseAdmin
          .from('profiles')
          .update({
            subscription_status: 'active',
            access_expires_at: new Date(subscription.current_period_end * 1000).toISOString()
          })
          .eq('stripe_customer_id', customerId);

        if (error) console.error('Erro ao reativar assinatura:', error);
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err)
    // Log detalhado para debug, mas retornando 400 para o Stripe saber que falhou
    console.error(`⚠️ Erro Webhook Critical: ${errorMessage}`)
    return new Response(errorMessage, { status: 400 })
  }
})