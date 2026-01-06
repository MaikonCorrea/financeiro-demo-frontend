// supabase/functions/cancel-subscription/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import Stripe from 'https://esm.sh/stripe@11.1.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2022-11-15',
  httpClient: Stripe.createFetchHttpClient(),
})

serve(async (req) => {
  // Configurar CORS (para o teu frontend conseguir chamar essa função)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: { 
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    }})
  }

  try {
    // 1. Verificar quem está chamando (Autenticação do Supabase)
    const authHeader = req.headers.get('Authorization')!
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    )

    // Pega o usuário logado
    const { data: { user } } = await supabaseClient.auth.getUser()

    if (!user) {
      return new Response('Usuário não autenticado', { status: 401 })
    }

    // 2. Buscar o stripe_customer_id no banco de dados
    // Precisamos da chave ADMIN aqui para ler dados sensíveis se necessário, 
    // ou usamos o cliente normal se as regras RLS permitirem.
    const supabaseAdmin = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )
    
    const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('stripe_customer_id')
        .eq('id', user.id)
        .single()

    if (!profile || !profile.stripe_customer_id) {
        return new Response('Assinatura não encontrada.', { status: 404 })
    }

    // 3. Buscar as assinaturas ativas desse cliente no Stripe
    const subscriptions = await stripe.subscriptions.list({
        customer: profile.stripe_customer_id,
        status: 'active',
        limit: 1
    })

    if (subscriptions.data.length === 0) {
        return new Response('Nenhuma assinatura ativa encontrada no Stripe.', { status: 404 })
    }

    const subscriptionId = subscriptions.data[0].id

    // 4. Cancelar a assinatura
    // Opção A: Cancelar imediatamente (acesso acaba agora) -> stripe.subscriptions.del(subscriptionId)
    // Opção B: Cancelar no fim do período (acesso continua até o fim do mês pago) -> update com cancel_at_period_end
    
    // Vamos usar a Opção B (Mais comum e justa)
    const updatedSub = await stripe.subscriptions.update(subscriptionId, {
        cancel_at_period_end: true
    })

    console.log(`Assinatura ${subscriptionId} agendada para cancelar.`)

    return new Response(JSON.stringify({ message: 'Assinatura cancelada com sucesso (ativa até o fim do período)', data: updatedSub }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    })

  } catch (error) {
    console.error(error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    })
  }
})