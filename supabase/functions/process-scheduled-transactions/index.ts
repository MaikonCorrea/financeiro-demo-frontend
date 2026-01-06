import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Lida com requisições OPTIONS (CORS)
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ATENÇÃO: A automação de pagamentos foi desativada intencionalmente.
    // O sistema agora espera que o usuário clique em "Baixar" manualmente no frontend.
    // Se a automação estiver ativa, as contas vencidas somem dos alertas e são pagas sozinhas,
    // o que não é o comportamento desejado.

    console.log("Processamento automático desativado. O sistema aguarda baixa manual do usuário.");

    return new Response(
      JSON.stringify({
        success: true,
        message: "Automatic processing is disabled via code override. User must pay manually.",
        processed: 0,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : String(error) }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});