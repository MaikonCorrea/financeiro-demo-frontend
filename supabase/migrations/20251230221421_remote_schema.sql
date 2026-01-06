


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."delete_inactive_users"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Verifica se o usuário que chamou a função é admin (Opcional, mas recomendado)
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Acesso negado: Apenas administradores podem executar esta ação.';
  END IF;

  -- Deleta usuários de auth.users (o cascade deve limpar o profile automaticamente)
  -- Critério: último login há mais de 3 meses OU criado há mais de 3 meses e nunca logou
  DELETE FROM auth.users
  WHERE 
    (last_sign_in_at < (now() - interval '3 months')) 
    OR 
    (last_sign_in_at IS NULL AND created_at < (now() - interval '3 months'));
    
END;
$$;


ALTER FUNCTION "public"."delete_inactive_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."delete_user_by_admin"("target_user_id" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  caller_is_admin boolean;
BEGIN
  -- Verifica se o usuário que está chamando a função é um administrador
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) INTO caller_is_admin;

  IF NOT caller_is_admin THEN
    RAISE EXCEPTION 'Acesso negado: Apenas administradores podem executar esta ação.';
  END IF;

  -- Impede que um admin se auto-delete
  IF auth.uid() = target_user_id THEN
    RAISE EXCEPTION 'Ação inválida: Um administrador não pode se auto-excluir.';
  END IF;

  -- Deleta o usuário da tabela auth.users. O cascade configurado no seu banco deve remover os dados relacionados.
  DELETE FROM auth.users WHERE id = target_user_id;

  RETURN json_build_object('success', true, 'message', 'Usuário e todos os seus dados foram excluídos com sucesso.');
END;
$$;


ALTER FUNCTION "public"."delete_user_by_admin"("target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_person_id uuid;
  v_cat_moradia uuid;
  v_cat_transporte uuid;
  v_cat_alimentacao uuid;
  v_cat_lazer uuid;
  v_cat_saude uuid;
  v_cat_educacao uuid;
BEGIN
  -- 1. Cria o Perfil
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name');
  
  -- 2. Cria a Pessoa "Eu"
  INSERT INTO public.people (user_id, name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', 'Eu'))
  RETURNING id INTO v_person_id;

  -- 3. Categorias de Receita (SEM 'Aluguel' conforme seu pedido)
  INSERT INTO public.income_categories (user_id, name) VALUES
    (NEW.id, 'Salário'),
    (NEW.id, 'Renda Extra'),
    (NEW.id, 'Investimentos');
    -- (NEW.id, 'Outros') -- Caso queira manter o "Outros" antigo, pode descomentar.
  
  -- 4. Categorias de Despesa e Subtipos
  
  -- Moradia
  INSERT INTO public.expense_categories (user_id, name, color) 
  VALUES (NEW.id, 'Moradia', '#3b82f6')
  RETURNING id INTO v_cat_moradia;

  INSERT INTO public.expense_types (user_id, category_id, name) VALUES
    (NEW.id, v_cat_moradia, 'Aluguel/Condomínio'),
    (NEW.id, v_cat_moradia, 'Energia Elétrica'),
    (NEW.id, v_cat_moradia, 'Água/Esgoto'),
    (NEW.id, v_cat_moradia, 'Internet/TV');

  -- Transporte
  INSERT INTO public.expense_categories (user_id, name, color) 
  VALUES (NEW.id, 'Transporte', '#ef4444')
  RETURNING id INTO v_cat_transporte;

  INSERT INTO public.expense_types (user_id, category_id, name) VALUES
    (NEW.id, v_cat_transporte, 'Combustível'),
    (NEW.id, v_cat_transporte, 'Uber/Táxi/Ônibus'),
    (NEW.id, v_cat_transporte, 'Manutenção Veicular'),
    (NEW.id, v_cat_transporte, 'IPVA/Seguro');

  -- Alimentação
  INSERT INTO public.expense_categories (user_id, name, color) 
  VALUES (NEW.id, 'Alimentação', '#22c55e')
  RETURNING id INTO v_cat_alimentacao;

  INSERT INTO public.expense_types (user_id, category_id, name) VALUES
    (NEW.id, v_cat_alimentacao, 'Supermercado'),
    (NEW.id, v_cat_alimentacao, 'Restaurantes'),
    (NEW.id, v_cat_alimentacao, 'Lanches/Café'),
    (NEW.id, v_cat_alimentacao, 'Delivery');

  -- Lazer
  INSERT INTO public.expense_categories (user_id, name, color) 
  VALUES (NEW.id, 'Lazer', '#a855f7')
  RETURNING id INTO v_cat_lazer;

  INSERT INTO public.expense_types (user_id, category_id, name) VALUES
    (NEW.id, v_cat_lazer, 'Cinema/Streaming'),
    (NEW.id, v_cat_lazer, 'Viagens'),
    (NEW.id, v_cat_lazer, 'Hobbies');

  -- Saúde
  INSERT INTO public.expense_categories (user_id, name, color) 
  VALUES (NEW.id, 'Saúde', '#14b8a6')
  RETURNING id INTO v_cat_saude;

  INSERT INTO public.expense_types (user_id, category_id, name) VALUES
    (NEW.id, v_cat_saude, 'Farmácia'),
    (NEW.id, v_cat_saude, 'Consultas/Exames'),
    (NEW.id, v_cat_saude, 'Plano de Saúde');

  -- Educação
  INSERT INTO public.expense_categories (user_id, name, color) 
  VALUES (NEW.id, 'Educação', '#f59e0b')
  RETURNING id INTO v_cat_educacao;
  
  INSERT INTO public.expense_types (user_id, category_id, name) VALUES
    (NEW.id, v_cat_educacao, 'Cursos/Faculdade'),
    (NEW.id, v_cat_educacao, 'Material Escolar/Livros');
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
    AND role = 'admin'
  );
END;
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."start_free_trial"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  current_status text;
BEGIN
  -- Verifica o status atual do usuário que chamou a função
  SELECT subscription_status INTO current_status
  FROM profiles
  WHERE id = auth.uid();

  -- Bloqueia se o usuário já não for 'pending' (já usou trial ou assinou antes)
  IF current_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Você não é elegível para o teste grátis.';
  END IF;

  -- Atualiza o perfil ativando o trial de 7 dias
  UPDATE profiles
  SET 
    subscription_status = 'trial',
    plan_type = 'trial',
    access_expires_at = (NOW() + INTERVAL '7 days')
  WHERE id = auth.uid();
END;
$$;


ALTER FUNCTION "public"."start_free_trial"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_last_sign_in"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  UPDATE public.profiles
  SET last_sign_in_at = NEW.last_sign_in_at
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_last_sign_in"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_last_activity"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  UPDATE public.profiles
  SET last_activity_at = now()
  WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_last_activity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."budgets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "expense_category_id" "uuid" NOT NULL,
    "month" integer NOT NULL,
    "year" integer NOT NULL,
    "limit_amount" numeric NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "alert_threshold" integer DEFAULT 80 NOT NULL,
    CONSTRAINT "budgets_alert_threshold_check" CHECK ((("alert_threshold" >= 75) AND ("alert_threshold" <= 90))),
    CONSTRAINT "budgets_limit_amount_check" CHECK (("limit_amount" >= (0)::numeric)),
    CONSTRAINT "budgets_month_check" CHECK ((("month" >= 0) AND ("month" <= 12))),
    CONSTRAINT "budgets_year_check" CHECK ((("year" >= 2000) AND ("year" <= 2100)))
);


ALTER TABLE "public"."budgets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cancellation_feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "reasons" "text"[] NOT NULL,
    "comment" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."cancellation_feedback" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "color" "text" DEFAULT '#6366f1'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "is_credit_card" boolean DEFAULT false,
    "payment_day" integer,
    "closing_days" integer DEFAULT 0,
    "is_archived" boolean DEFAULT false,
    CONSTRAINT "expense_categories_payment_day_check" CHECK ((("payment_day" >= 1) AND ("payment_day" <= 31)))
);


ALTER TABLE "public"."expense_categories" OWNER TO "postgres";


COMMENT ON COLUMN "public"."expense_categories"."is_credit_card" IS 'Define se esta categoria se comporta como cartão de crédito (parcelamento)';



COMMENT ON COLUMN "public"."expense_categories"."payment_day" IS 'Dia do mês que vence a fatura deste cartão';



CREATE TABLE IF NOT EXISTS "public"."expense_types" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "category_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."expense_types" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."income_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."income_categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."people" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."people" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "role" "text" DEFAULT 'user'::"text",
    "email" "text",
    "subscription_status" "text" DEFAULT 'pending'::"text",
    "access_expires_at" timestamp with time zone,
    "terms_accepted_at" timestamp with time zone,
    "last_sign_in_at" timestamp with time zone,
    "last_seen_announcement_at" timestamp with time zone DEFAULT '2000-01-01 00:00:00+00'::timestamp with time zone,
    "plan_type" "text",
    "stripe_customer_id" "text",
    "preferences_set" boolean DEFAULT false NOT NULL,
    "notification_settings" "jsonb" DEFAULT '{"alerts": {"upcoming_bills": false, "inactivity_reminder": false}, "push_enabled": false}'::"jsonb" NOT NULL,
    "last_activity_at" timestamp with time zone,
    CONSTRAINT "profiles_plan_type_check" CHECK ((("plan_type" IS NULL) OR ("plan_type" = ANY (ARRAY['trial'::"text", 'monthly'::"text", 'quarterly'::"text", 'yearly'::"text"])))),
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['user'::"text", 'admin'::"text"]))),
    CONSTRAINT "profiles_subscription_status_check" CHECK (("subscription_status" = ANY (ARRAY['pending'::"text", 'trial'::"text", 'active'::"text", 'expired'::"text", 'blocked'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_subscriptions" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "subscription" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."push_subscriptions" OWNER TO "postgres";


ALTER TABLE "public"."push_subscriptions" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."push_subscriptions_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."scheduled_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "amount" numeric NOT NULL,
    "description" "text",
    "expense_category_id" "uuid",
    "expense_type_id" "uuid",
    "income_category_id" "uuid",
    "person_id" "uuid",
    "start_date" "date" NOT NULL,
    "frequency" "text" NOT NULL,
    "occurrences" integer,
    "remaining_occurrences" integer,
    "next_execution_date" "date",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "transaction_group_id" "uuid",
    "installment_number" integer,
    "total_installments" integer,
    "created_by_transaction_id" "uuid",
    CONSTRAINT "scheduled_transactions_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "scheduled_transactions_frequency_check" CHECK (("frequency" = ANY (ARRAY['once'::"text", 'daily'::"text", 'weekly'::"text", 'monthly'::"text", 'yearly'::"text"]))),
    CONSTRAINT "scheduled_transactions_occurrences_check" CHECK ((("occurrences" IS NULL) OR ("occurrences" > 0))),
    CONSTRAINT "scheduled_transactions_remaining_occurrences_check" CHECK ((("remaining_occurrences" IS NULL) OR ("remaining_occurrences" >= 0))),
    CONSTRAINT "scheduled_transactions_type_check" CHECK (("type" = ANY (ARRAY['income'::"text", 'expense'::"text"])))
);


ALTER TABLE "public"."scheduled_transactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."system_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "message" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "user_id" "uuid"
);


ALTER TABLE "public"."system_announcements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "date" "date" NOT NULL,
    "description" "text",
    "person_id" "uuid",
    "income_category_id" "uuid",
    "expense_category_id" "uuid",
    "expense_type_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "scheduled_transaction_id" "uuid",
    "scheduled_date" "date",
    "expected_amount" numeric,
    "paid_amount" numeric,
    "interest_amount" numeric DEFAULT 0,
    "payment_status" "text" DEFAULT 'paid'::"text",
    "transaction_group_id" "uuid",
    "installment_number" integer,
    "total_installments" integer,
    "is_credit_card" boolean DEFAULT false,
    "paid_items_details" "jsonb",
    "linked_scheduled_transaction_id" "uuid",
    CONSTRAINT "transactions_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "transactions_type_check" CHECK (("type" = ANY (ARRAY['income'::"text", 'expense'::"text"])))
);


ALTER TABLE "public"."transactions" OWNER TO "postgres";


COMMENT ON COLUMN "public"."transactions"."scheduled_transaction_id" IS 'Reference to the scheduled transaction that originated this payment';



COMMENT ON COLUMN "public"."transactions"."scheduled_date" IS 'Original scheduled/expected date for this payment';



COMMENT ON COLUMN "public"."transactions"."expected_amount" IS 'Expected/scheduled amount';



COMMENT ON COLUMN "public"."transactions"."paid_amount" IS 'Actual amount paid';



COMMENT ON COLUMN "public"."transactions"."interest_amount" IS 'Interest/penalty amount (if paid_amount > expected_amount)';



COMMENT ON COLUMN "public"."transactions"."payment_status" IS 'Payment status (paid, pending, etc)';



COMMENT ON COLUMN "public"."transactions"."transaction_group_id" IS 'ID único que conecta todas as parcelas de uma mesma compra';



ALTER TABLE ONLY "public"."budgets"
    ADD CONSTRAINT "budgets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."budgets"
    ADD CONSTRAINT "budgets_user_id_expense_category_id_month_year_key" UNIQUE ("user_id", "expense_category_id", "month", "year");



ALTER TABLE ONLY "public"."cancellation_feedback"
    ADD CONSTRAINT "cancellation_feedback_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_types"
    ADD CONSTRAINT "expense_types_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."income_categories"
    ADD CONSTRAINT "income_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."people"
    ADD CONSTRAINT "people_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_subscription_key" UNIQUE ("user_id", "subscription");



ALTER TABLE ONLY "public"."scheduled_transactions"
    ADD CONSTRAINT "scheduled_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."system_announcements"
    ADD CONSTRAINT "system_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_scheduled_transactions_active_next_date" ON "public"."scheduled_transactions" USING "btree" ("user_id", "next_execution_date") WHERE ("is_active" = true);



CREATE INDEX "idx_scheduled_transactions_created_by" ON "public"."scheduled_transactions" USING "btree" ("created_by_transaction_id");



CREATE INDEX "idx_scheduled_transactions_group_id" ON "public"."scheduled_transactions" USING "btree" ("transaction_group_id");



CREATE INDEX "idx_transactions_group_id" ON "public"."transactions" USING "btree" ("transaction_group_id");



CREATE INDEX "idx_transactions_payment_status" ON "public"."transactions" USING "btree" ("payment_status");



CREATE INDEX "idx_transactions_scheduled_id" ON "public"."transactions" USING "btree" ("scheduled_transaction_id");



CREATE INDEX "idx_transactions_user_category" ON "public"."transactions" USING "btree" ("user_id", "expense_category_id");



CREATE INDEX "idx_transactions_user_date" ON "public"."transactions" USING "btree" ("user_id", "date" DESC);



CREATE OR REPLACE TRIGGER "on_transaction_change" AFTER INSERT OR UPDATE ON "public"."transactions" FOR EACH ROW EXECUTE FUNCTION "public"."update_last_activity"();



CREATE OR REPLACE TRIGGER "update_budgets_updated_at" BEFORE UPDATE ON "public"."budgets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_expense_categories_updated_at" BEFORE UPDATE ON "public"."expense_categories" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_expense_types_updated_at" BEFORE UPDATE ON "public"."expense_types" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_income_categories_updated_at" BEFORE UPDATE ON "public"."income_categories" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_people_updated_at" BEFORE UPDATE ON "public"."people" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_scheduled_transactions_updated_at" BEFORE UPDATE ON "public"."scheduled_transactions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_transactions_updated_at" BEFORE UPDATE ON "public"."transactions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."budgets"
    ADD CONSTRAINT "budgets_expense_category_id_fkey" FOREIGN KEY ("expense_category_id") REFERENCES "public"."expense_categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."budgets"
    ADD CONSTRAINT "budgets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cancellation_feedback"
    ADD CONSTRAINT "cancellation_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_types"
    ADD CONSTRAINT "expense_types_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_types"
    ADD CONSTRAINT "expense_types_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."scheduled_transactions"
    ADD CONSTRAINT "fk_created_by_transaction" FOREIGN KEY ("created_by_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."income_categories"
    ADD CONSTRAINT "income_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."people"
    ADD CONSTRAINT "people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."scheduled_transactions"
    ADD CONSTRAINT "scheduled_transactions_expense_category_id_fkey" FOREIGN KEY ("expense_category_id") REFERENCES "public"."expense_categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."scheduled_transactions"
    ADD CONSTRAINT "scheduled_transactions_expense_type_id_fkey" FOREIGN KEY ("expense_type_id") REFERENCES "public"."expense_types"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."scheduled_transactions"
    ADD CONSTRAINT "scheduled_transactions_income_category_id_fkey" FOREIGN KEY ("income_category_id") REFERENCES "public"."income_categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."scheduled_transactions"
    ADD CONSTRAINT "scheduled_transactions_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."system_announcements"
    ADD CONSTRAINT "system_announcements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_expense_category_id_fkey" FOREIGN KEY ("expense_category_id") REFERENCES "public"."expense_categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_expense_type_id_fkey" FOREIGN KEY ("expense_type_id") REFERENCES "public"."expense_types"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_income_category_id_fkey" FOREIGN KEY ("income_category_id") REFERENCES "public"."income_categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_linked_scheduled_transaction_id_fkey" FOREIGN KEY ("linked_scheduled_transaction_id") REFERENCES "public"."scheduled_transactions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_scheduled_transaction_id_fkey" FOREIGN KEY ("scheduled_transaction_id") REFERENCES "public"."scheduled_transactions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Admins can update all profiles" ON "public"."profiles" FOR UPDATE USING ("public"."is_admin"());



CREATE POLICY "Admins can view all profiles" ON "public"."profiles" FOR SELECT USING ("public"."is_admin"());



CREATE POLICY "Admins podem criar avisos" ON "public"."system_announcements" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins podem ver todos feedbacks" ON "public"."cancellation_feedback" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Todos podem ler avisos" ON "public"."system_announcements" FOR SELECT USING (("auth"."role"() = 'authenticated'::"text"));



CREATE POLICY "Users can delete their own subscriptions" ON "public"."push_subscriptions" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert own profile" ON "public"."profiles" FOR INSERT WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can insert their own subscriptions" ON "public"."push_subscriptions" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own budgets" ON "public"."budgets" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own expense categories" ON "public"."expense_categories" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own expense types" ON "public"."expense_types" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own income categories" ON "public"."income_categories" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own people" ON "public"."people" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own scheduled transactions" ON "public"."scheduled_transactions" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own transactions" ON "public"."transactions" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can select their own subscriptions" ON "public"."push_subscriptions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update own profile" ON "public"."profiles" FOR UPDATE USING (("auth"."uid"() = "id"));



CREATE POLICY "Users can view own profile" ON "public"."profiles" FOR SELECT USING (("auth"."uid"() = "id"));



CREATE POLICY "Usuários podem inserir seu próprio feedback" ON "public"."cancellation_feedback" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Usuários podem ver seu próprio feedback" ON "public"."cancellation_feedback" FOR SELECT USING (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."budgets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cancellation_feedback" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expense_categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expense_types" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."income_categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."scheduled_transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."system_announcements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."transactions" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."profiles";






GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

















































































































































































GRANT ALL ON FUNCTION "public"."delete_inactive_users"() TO "anon";
GRANT ALL ON FUNCTION "public"."delete_inactive_users"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."delete_inactive_users"() TO "service_role";



GRANT ALL ON FUNCTION "public"."delete_user_by_admin"("target_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."delete_user_by_admin"("target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."delete_user_by_admin"("target_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."start_free_trial"() TO "anon";
GRANT ALL ON FUNCTION "public"."start_free_trial"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."start_free_trial"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_last_sign_in"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_last_sign_in"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_last_sign_in"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_last_activity"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_last_activity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_last_activity"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";
























GRANT ALL ON TABLE "public"."budgets" TO "anon";
GRANT ALL ON TABLE "public"."budgets" TO "authenticated";
GRANT ALL ON TABLE "public"."budgets" TO "service_role";



GRANT ALL ON TABLE "public"."cancellation_feedback" TO "anon";
GRANT ALL ON TABLE "public"."cancellation_feedback" TO "authenticated";
GRANT ALL ON TABLE "public"."cancellation_feedback" TO "service_role";



GRANT ALL ON TABLE "public"."expense_categories" TO "anon";
GRANT ALL ON TABLE "public"."expense_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_categories" TO "service_role";



GRANT ALL ON TABLE "public"."expense_types" TO "anon";
GRANT ALL ON TABLE "public"."expense_types" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_types" TO "service_role";



GRANT ALL ON TABLE "public"."income_categories" TO "anon";
GRANT ALL ON TABLE "public"."income_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."income_categories" TO "service_role";



GRANT ALL ON TABLE "public"."people" TO "anon";
GRANT ALL ON TABLE "public"."people" TO "authenticated";
GRANT ALL ON TABLE "public"."people" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."push_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "service_role";



GRANT ALL ON SEQUENCE "public"."push_subscriptions_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."push_subscriptions_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."push_subscriptions_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."scheduled_transactions" TO "anon";
GRANT ALL ON TABLE "public"."scheduled_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."scheduled_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."system_announcements" TO "anon";
GRANT ALL ON TABLE "public"."system_announcements" TO "authenticated";
GRANT ALL ON TABLE "public"."system_announcements" TO "service_role";



GRANT ALL ON TABLE "public"."transactions" TO "anon";
GRANT ALL ON TABLE "public"."transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."transactions" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































drop extension if exists "pg_net";

create extension if not exists "pg_net" with schema "public";

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_auth_user_login AFTER UPDATE OF last_sign_in_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.sync_last_sign_in();


