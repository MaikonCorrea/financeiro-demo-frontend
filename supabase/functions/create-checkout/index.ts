import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import Stripe from 'https://esm.sh/stripe@11.1.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2' // <--- IMPORTANTE

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') as string, {
  apiVersion: '2022-11-15',
  httpClient: Stripe.createFetchHttpClient(),
})

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { planType, userId } = await req.json()
    const frontendUrl = Deno.env.get('FRONTEND_URL') ?? req.headers.get('origin') ?? 'http://localhost:8080';

    // --- NOVO: Buscar se o usuário já tem um Customer ID no Stripe ---
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '' // Usar a Service Role para garantir acesso
    )

    const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('stripe_customer_id')
        .eq('id', userId)
        .single()
    
    const existingCustomerId = profile?.stripe_customer_id;
    // ---------------------------------------------------------------

    const prices: Record<string, string> = {
      monthly: Deno.env.get('STRIPE_PRICE_MONTHLY') ?? '',
      quarterly: Deno.env.get('STRIPE_PRICE_QUARTERLY') ?? '',
      yearly: Deno.env.get('STRIPE_PRICE_YEARLY') ?? '',
    }

    if (!prices[planType]) throw new Error('Plano inválido')

    // Configuração da Sessão
    const sessionConfig: any = {
      payment_method_types: ['card'],
      line_items: [
        {
          price: prices[planType],
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url: `${frontendUrl}/?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}`,
      metadata: {
        userId,
        planType,
      },
    }

    // SE JÁ EXISTIR CUSTOMER, REUSA (Isso permite listar as assinaturas antigas depois)
    if (existingCustomerId) {
        sessionConfig.customer = existingCustomerId;
        // Opcional: Para permitir que o usuário edite o email no checkout se quiser:
        // sessionConfig.customer_update = { name: 'auto', address: 'auto' };
    }

    const session = await stripe.checkout.sessions.create(sessionConfig)

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    console.error(error)
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})