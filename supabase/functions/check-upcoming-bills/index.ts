import { createClient } from 'npm:@supabase/supabase-js@2';
import { format, addDays } from 'npm:date-fns@2.30.0';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

// Configure com um email administrativo válido para o protocolo VAPID
const vapidEmail = 'mailto:mksystemcontrolefinanceiro@gmail.com'; 
const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidEmail, vapidPublicKey, vapidPrivateKey);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const today = format(new Date(), 'yyyy-MM-dd');
    const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');

    // 1. Busca transações agendadas (despesas e receitas) vencendo hoje ou amanhã
    // Filtra apenas as ativas (is_active=true), ou seja, que ainda não foram baixadas/pagas neste ciclo
    const { data: transactions, error: txError } = await supabase
      .from('scheduled_transactions')
      .select('user_id, description, type, amount, next_execution_date')
      .lte('next_execution_date', tomorrow)
      .eq('is_active', true);

    if (txError) throw txError;

    if (!transactions || transactions.length === 0) {
      return new Response(JSON.stringify({ message: 'Nenhuma transação pendente encontrada.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. Agrupa por usuário
    const userTransactions: Record<string, { expenses: number, incomes: number, count: number }> = {};
    
    transactions.forEach(tx => {
      if (!userTransactions[tx.user_id]) {
        userTransactions[tx.user_id] = { expenses: 0, incomes: 0, count: 0 };
      }
      if (tx.type === 'expense') {
        userTransactions[tx.user_id].expenses += 1;
      } else if (tx.type === 'income') {
        userTransactions[tx.user_id].incomes += 1;
      }
      userTransactions[tx.user_id].count++;
    });

    const userIds = Object.keys(userTransactions);

    // 3. Busca perfis que aceitam notificações de contas a vencer (upcoming_bills)
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id')
      .in('id', userIds)
      .eq('notification_settings->alerts->>upcoming_bills', 'true');

    if (profilesError) throw profilesError;

    if (!profiles || profiles.length === 0) {
      return new Response(JSON.stringify({ message: 'Nenhum usuário elegível para notificação.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const eligibleUserIds = profiles.map(p => p.id);

    // 4. Busca inscrições de push
    const { data: subscriptions, error: subsError } = await supabase
      .from('push_subscriptions')
      .select('user_id, subscription')
      .in('user_id', eligibleUserIds);

    if (subsError) throw subsError;

    // 5. Envia notificações
    const promises = subscriptions.map(async (sub) => {
      const summary = userTransactions[sub.user_id];
      if (!summary) return;

      let title = 'Lembrete Financeiro 📅';
      let body = '';

      if (summary.expenses > 0 && summary.incomes > 0) {
        body = `Você tem ${summary.expenses} conta(s) a pagar e ${summary.incomes} recebimento(s) pendentes.`;
      } else if (summary.expenses > 0) {
        body = `Atenção! Você tem ${summary.expenses} conta(s) pendentes ou vencendo em breve.`;
      } else if (summary.incomes > 0) {
        body = `Boas notícias! Você tem ${summary.incomes} recebimento(s) pendente(s).`;
      } else {
        return;
      }

      const payload = JSON.stringify({
        title,
        body,
        icon: '/pwa-192x192.png',
        data: { url: '/scheduled' }
      });

      try {
        return await webpush.sendNotification(sub.subscription, payload);
      } catch (error: any) {
        console.error(`Falha ao enviar para o usuário ${sub.user_id}:`, error.body || error.message);
        if (error.statusCode === 410 || error.statusCode === 404) {
          console.log(`Inscrição expirada para o usuário ${sub.user_id}. Removendo do banco: ${sub.subscription.endpoint}`);
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('subscription->>endpoint', sub.subscription.endpoint);
        }
        // Re-lança o erro para ser pego pelo Promise.allSettled
        throw error;
      }
    });

    const results = await Promise.allSettled(promises);
    const successful = results.filter(r => r.status === 'fulfilled').length;

    return new Response(JSON.stringify({ message: `Processamento concluído. Sucesso: ${successful}, Falhas: ${results.length - successful}` }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
