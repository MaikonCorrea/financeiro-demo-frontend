-- Função de Fechamento Mensal Autocorretivo (Self-Healing)
CREATE OR REPLACE FUNCTION public.process_monthly_closing(p_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_ref_date date := CURRENT_DATE;
  v_start_curr date; -- Início do mês ATUAL
  v_end_curr date;   -- Fim do mês ATUAL
  v_start_prev date; -- Início do mês ANTERIOR
  v_end_prev date;   -- Fim do mês ANTERIOR
  
  v_prev_income numeric := 0;
  v_prev_expense numeric := 0;
  v_balance numeric := 0;
  
  v_person_id uuid;
  v_category_id uuid;
  v_existing_trans_id uuid; -- ID da transação de saldo, se já existir
BEGIN
  -- 1. Definição das Datas (Janela de Tempo)
  v_start_curr := date_trunc('month', v_ref_date);
  v_end_curr := (date_trunc('month', v_ref_date) + interval '1 month - 1 day')::date;
  
  v_start_prev := (v_start_curr - interval '1 month')::date;
  v_end_prev := (v_start_curr - interval '1 day')::date;

  -- 2. Cálculos do Mês ANTERIOR (Sempre recalcula tudo para garantir precisão)
  
  -- 2a. Entradas: Soma tudo o que entrou no mês passado (incluindo o saldo que veio do mês retrasado)
  SELECT COALESCE(SUM(amount), 0) INTO v_prev_income
  FROM public.transactions
  WHERE user_id = p_user_id
    AND date BETWEEN v_start_prev AND v_end_prev
    AND type = 'income'
    AND payment_status = 'paid'; -- Apenas efetivados

  -- 2b. Saídas: Soma gastos reais (ignora compras no crédito, pois elas só saem no pagamento da fatura)
  SELECT COALESCE(SUM(amount), 0) INTO v_prev_expense
  FROM public.transactions
  WHERE user_id = p_user_id
    AND date BETWEEN v_start_prev AND v_end_prev
    AND type = 'expense'
    AND payment_status = 'paid'
    AND is_credit_card = false;

  -- Resultado Líquido de Caixa do mês passado
  v_balance := v_prev_income - v_prev_expense;

  -- 3. Verifica se JÁ existe um lançamento de "Saldo Anterior" neste mês atual
  SELECT id INTO v_existing_trans_id
  FROM public.transactions
  WHERE user_id = p_user_id
    AND description LIKE 'Saldo do mês anterior%'
    AND type = 'income'
    AND date BETWEEN v_start_curr AND v_end_curr
  LIMIT 1;

  -- 4. Lógica de Atualização (Upsert / Delete)
  
  IF v_balance > 0 THEN
    -- CENÁRIO A: Sobrou dinheiro positivo
    
    IF v_existing_trans_id IS NOT NULL THEN
      -- Se já existe, ATUALIZA o valor (Corrige o bug de dados desatualizados)
      UPDATE public.transactions 
      SET amount = v_balance, 
          updated_at = now() 
      WHERE id = v_existing_trans_id;
      
      RETURN json_build_object('success', true, 'message', 'Saldo atualizado com novo cálculo.', 'amount', v_balance);
    ELSE
      -- Se não existe, CRIA um novo lançamento
      
      -- Busca ou Cria a Pessoa "Saldo Anterior"
      SELECT id INTO v_person_id FROM public.people WHERE user_id = p_user_id AND name = 'Saldo Anterior';
      IF v_person_id IS NULL THEN
        INSERT INTO public.people (user_id, name) VALUES (p_user_id, 'Saldo Anterior') RETURNING id INTO v_person_id;
      END IF;

      -- Busca ou Cria a Categoria "Saldo Anterior"
      SELECT id INTO v_category_id FROM public.income_categories WHERE user_id = p_user_id AND name = 'Saldo Anterior';
      IF v_category_id IS NULL THEN
        SELECT id INTO v_category_id FROM public.income_categories WHERE user_id = p_user_id AND name = 'Outros';
        IF v_category_id IS NULL THEN
          INSERT INTO public.income_categories (user_id, name) VALUES (p_user_id, 'Saldo Anterior') RETURNING id INTO v_category_id;
        END IF;
      END IF;

      INSERT INTO public.transactions (
        user_id, description, amount, type, date, income_category_id, person_id, payment_status, is_credit_card
      ) VALUES (
        p_user_id,
        'Saldo do mês anterior (Automático pelo sistema)', -- Observação solicitada
        v_balance,
        'income',
        v_start_curr, -- Data sempre dia 01 do mês atual
        v_category_id,
        v_person_id,
        'paid',
        false
      );
      
      RETURN json_build_object('success', true, 'message', 'Fechamento criado com sucesso.', 'amount', v_balance);
    END IF;

  ELSE
    -- CENÁRIO B: Saldo Zero ou Negativo
    
    IF v_existing_trans_id IS NOT NULL THEN
      -- Se o saldo recalculado for <= 0, removemos a entrada antiga para não poluir
      DELETE FROM public.transactions WHERE id = v_existing_trans_id;
      RETURN json_build_object('success', true, 'message', 'Saldo zerou após recálculo. Lançamento removido.', 'amount', 0);
    ELSE
      RETURN json_build_object('success', true, 'message', 'Saldo não positivo. Nada a fazer.', 'amount', v_balance);
    END IF;
    
  END IF;

EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;