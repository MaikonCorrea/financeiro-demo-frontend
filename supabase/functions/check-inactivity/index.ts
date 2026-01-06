import { createClient } from 'npm:@supabase/supabase-js@2';
import { subDays } from 'npm:date-fns@2.30.0';
import webpush from 'npm:web-push@3.6.7';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

// Configure com um email administrativo válido para o protocolo VAPID
const vapidEmail = 'mailto:mksystemcontrolefinanceiro@gmail.com'; // Substitua pelo seu e-mail real
const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidEmail, vapidPublicKey, vapidPrivateKey);
}

Deno.serve(async (_req) => {
  try {
    // 1. Define o limite de inatividade (1 dia)
    const inactivityThreshold = subDays(new Date(), 1).toISOString();

    // 2. Busca usuários inativos que aceitaram o lembrete
    // Filtra por last_activity_at anterior a 1 dia atrás E configuração ativa
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id')
      .lt('last_activity_at', inactivityThreshold)
      .eq('notification_settings->alerts->>inactivity_reminder', 'true');

    if (profilesError) {
      console.error('Erro ao buscar perfis:', profilesError);
      throw profilesError;
    }

    if (!profiles || profiles.length === 0) {
      return new Response(JSON.stringify({ message: 'Nenhum usuário inativo encontrado.' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const userIds = profiles.map((p) => p.id);

    // 3. Busca as inscrições de push (Assumindo tabela 'push_subscriptions')
    const { data: subscriptions, error: subsError } = await supabase
      .from('push_subscriptions')
      .select('user_id, subscription')
      .in('user_id', userIds);

    if (subsError) {
      console.error('Erro ao buscar inscrições:', subsError);
      throw subsError;
    }

    if (!subscriptions || subscriptions.length === 0) {
      return new Response(JSON.stringify({ message: 'Usuários inativos encontrados, mas sem inscrição de push.' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 4. Prepara e envia as notificações
    const notificationPayload = JSON.stringify({
      title: 'Sentimos sua falta!',
      body: 'Faz 1 dia que você não registra seus gastos. Mantenha o controle!',
      icon: '/icon-192x192.png', // Certifique-se que este ícone existe na pasta public
      data: { url: '/' }
    });

    const pushPromises = subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription, notificationPayload);
      } catch (error: any) {
        console.error(`Falha ao enviar lembrete de inatividade para ${sub.user_id}:`, error.body || error.message);
        // Se a inscrição não existe mais ou expirou (410 Gone / 404 Not Found)
        if (error.statusCode === 410 || error.statusCode === 404) {
          console.log(`Inscrição expirada para o usuário ${sub.user_id}. Removendo do banco: ${sub.subscription.endpoint}`);
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('subscription->>endpoint', sub.subscription.endpoint);
        }
        throw error; // Re-lança o erro para ser pego pelo Promise.allSettled
      }
    });

    const results = await Promise.allSettled(pushPromises);
    const sentCount = results.filter((r) => r.status === 'fulfilled').length;
    const failedCount = results.length - sentCount;

    return new Response(
      JSON.stringify({ 
        message: `Processamento concluído.`, 
        users_inactive: profiles.length,
        notifications_sent: sentCount,
        notifications_failed: failedCount
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
