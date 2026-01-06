import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

// Configure as chaves VAPID a partir das variáveis de ambiente
const vapidEmail = 'mailto:mksystemcontrolefinanceiro@gmail.com'; // Substitua pelo seu e-mail real
const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';

if (!vapidPublicKey || !vapidPrivateKey) {
  console.error('⚠️ Chaves VAPID não encontradas nas variáveis de ambiente!');
} else {
  webpush.setVapidDetails(vapidEmail, vapidPublicKey, vapidPrivateKey);
}

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': req.headers.get('Origin') || '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('Missing Authorization header');
    }

    if (authHeader.includes(Deno.env.get('SUPABASE_ANON_KEY') ?? '')) {
      return new Response(
        JSON.stringify({ error: 'Token inválido. Você está usando a chave anônima. Faça login na aplicação para testar.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // A função precisa ser chamada com o token de autenticação do usuário.
    // O cliente Supabase o utilizará automaticamente.
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { 
        global: { headers: { Authorization: authHeader } },
      }
    );

    // 1. Obtém o usuário autenticado
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error('Auth Error:', userError);
      return new Response(JSON.stringify({ error: 'Usuário não autenticado.', details: userError }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    console.log(`Usuário autenticado: ${user.id}`);

    console.log('Iniciando consulta à tabela push_subscriptions...');

    // 2. Busca as inscrições de push do usuário
    const { data: subscriptions, error: subsError } = await supabase
      .from('push_subscriptions')
      .select('subscription')
      .eq('user_id', user.id);

    if (subsError) {
      console.error('Erro ao consultar o banco de dados:', subsError);
      throw subsError;
    }
    
    console.log(`Consulta finalizada. Inscrições encontradas: ${subscriptions?.length ?? 0}`);

    if (!subscriptions || subscriptions.length === 0) {
      console.log(`Usuário ${user.id} não possui inscrições na tabela 'push_subscriptions'.`);
      return new Response(JSON.stringify({ 
        error: 'SubscriptionNotFound',
        message: 'Nenhuma inscrição encontrada. Verifique se a VITE_VAPID_PUBLIC_KEY está configurada no frontend e se as notificações foram ativadas.' 
      }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Encontradas ${subscriptions.length} inscrições. Iniciando envio...`);

    // 3. Prepara e envia a notificação de teste
    const notificationPayload = JSON.stringify({
      title: 'Teste de Notificação! ✅',
      body: 'Se você recebeu esta mensagem, está tudo funcionando!',
      icon: '/pwa-192x192.png',
      data: { url: '/settings?tab=notifications' } // Direciona o usuário para as configurações ao clicar
    });

    const pushPromises = subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription, notificationPayload);
      } catch (error: any) {
        // Se a inscrição não existe mais ou expirou (410 Gone / 404 Not Found)
        if (error.statusCode === 410 || error.statusCode === 404) {
          console.log(`Inscrição expirada detectada. Removendo do banco: ${sub.subscription.endpoint}`);
          // Deleta a inscrição específica que falhou
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('subscription->>endpoint', sub.subscription.endpoint);
        }
        throw error; // Re-lança o erro para ser pego pelo Promise.allSettled
      }
    });

    const results = await Promise.allSettled(pushPromises);
    
    const successful = results.filter(r => r.status === 'fulfilled').length;
    const failures = results.filter(r => r.status === 'rejected').map(r => {
      const reason = (r as PromiseRejectedResult).reason;
      // O 'reason' do web-push é um objeto WebPushError. Vamos registrar mais detalhes.
      if (reason && typeof reason === 'object' && 'statusCode' in reason) {
        return {
          message: reason.message,
          statusCode: reason.statusCode,
          body: reason.body,
        };
      }
      return reason instanceof Error ? { message: reason.message } : reason;
    });

    if (failures.length > 0) {
      console.error('Erros no envio de push:', failures);
    }

    console.log(`Resultado: ${successful} enviados com sucesso, ${failures.length} falhas.`);

    return new Response(JSON.stringify({ message: `Processamento concluído. Sucesso: ${successful}, Falhas: ${failures.length}`, errors: failures }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    console.error('Erro na função send-test-notification:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
