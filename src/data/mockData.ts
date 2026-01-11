import { Database } from "@/integrations/supabase/types";

// ------------------------------------------------------------------
// TIPAGEM (Para o TypeScript nos ajudar)
// ------------------------------------------------------------------

// Este helper extrai o tipo exato de uma linha (Row) de qualquer tabela do Supabase
type TableRow<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

// ------------------------------------------------------------------
// DADOS GLOBAIS
// ------------------------------------------------------------------

export const MOCK_USER_ID = "user-123-mock";
export const MOCK_USER_EMAIL = "demo@financeiro.com";

// ------------------------------------------------------------------
// TABELAS (Mocks)
// ------------------------------------------------------------------

// 1. PROFILE (Perfil do Usuário)
export const mockProfiles: TableRow<"profiles">[] = [
  {
    id: MOCK_USER_ID,
    full_name: "Usuário Demo",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    role: "user",
    email: MOCK_USER_EMAIL,
    access_expires_at: new Date(
      new Date().setFullYear(new Date().getFullYear() + 1)
    ).toISOString(), // 1 ano de acesso
    subscription_status: "active",
    terms_accepted_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
    last_seen_announcement_at: new Date().toISOString(),
    plan_type: "yearly",
    preferences_set: true,
    notification_settings: {
      alerts: {
        upcoming_bills: true,
        inactivity_reminder: true,
      },
      push_enabled: true,
    },
    last_activity_at: new Date().toISOString(),
  },
];

// 2. CATEGORIAS DE DESPESA
export const mockExpenseCategories: TableRow<"expense_categories">[] = [
  {
    id: "cat-moradia",
    user_id: MOCK_USER_ID,
    name: "Moradia",
    color: "#ef4444",
    is_credit_card: false,
    payment_day: null,
    closing_days: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "cat-alimentacao",
    user_id: MOCK_USER_ID,
    name: "Alimentação",
    color: "#f97316",
    is_credit_card: false,
    payment_day: null,
    closing_days: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
    {
    id: "cat-lazer",
    user_id: MOCK_USER_ID,
    name: "Lazer",
    color: "#3b82f6",
    is_credit_card: false,
    payment_day: null,
    closing_days: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "cat-nubank",
    user_id: MOCK_USER_ID,
    name: "Nubank",
    color: "#8b5cf6",
    is_credit_card: true,
    payment_day: 10,
    closing_days: 5,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

// 3. CATEGORIAS DE RECEITA
export const mockIncomeCategories: TableRow<"income_categories">[] = [
  {
    id: "inc-salario",
    user_id: MOCK_USER_ID,
    name: "Salário",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "inc-freela",
    user_id: MOCK_USER_ID,
    name: "Freelance",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

// 4. PESSOAS
export const mockPeople: TableRow<"people">[] = [
  {
    id: "person-eu",
    user_id: MOCK_USER_ID,
    name: "Eu",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

// 5. TIPOS DE DESPESA
export const mockExpenseTypes: TableRow<"expense_types">[] = [
  {
    id: "type-aluguel",
    user_id: MOCK_USER_ID,
    category_id: "cat-moradia",
    name: "Aluguel",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "type-mercado",
    user_id: MOCK_USER_ID,
    category_id: "cat-alimentacao",
    name: "Supermercado",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "type-restaurante",
    user_id: MOCK_USER_ID,
    category_id: "cat-alimentacao",
    name: "Restaurante",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  
];

// 6. TRANSAÇÕES
export const mockTransactions: TableRow<"transactions">[] = [
  {
    id: "trans-1",
    user_id: MOCK_USER_ID,
    type: "income",
    amount: 5000.0,
    description: "Salário Mensal",
    date: new Date().toISOString().split("T")[0],
    payment_status: "paid",
    income_category_id: "inc-salario",
    expense_category_id: null,
    expense_type_id: null,
    person_id: "person-eu",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expected_amount: 5000.0,
    interest_amount: 0,
    paid_amount: 5000.0,
    scheduled_date: null,
    scheduled_transaction_id: null,
    is_credit_card: false,
    transaction_group_id: null,
    installment_number: null,
    total_installments: null,
  },
  {
    id: "trans-2",
    user_id: MOCK_USER_ID,
    type: "expense",
    amount: 1500.0,
    description: "Aluguel",
    date: new Date().toISOString().split("T")[0],
    payment_status: "paid",
    income_category_id: null,
    expense_category_id: "cat-moradia",
    expense_type_id: "type-aluguel",
    person_id: "person-eu",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expected_amount: 1500.0,
    interest_amount: 0,
    paid_amount: 1500.0,
    scheduled_date: null,
    scheduled_transaction_id: null,
    is_credit_card: false,
    transaction_group_id: null,
    installment_number: null,
    total_installments: null,
  },
    {
    id: "trans-3",
    user_id: MOCK_USER_ID,
    type: "expense",
    amount: 850.0,
    description: "Supermercado",
    date: new Date().toISOString().split("T")[0],
    payment_status: "paid",
    income_category_id: null,
    expense_category_id: "cat-alimentacao",
    expense_type_id: "type-mercado",
    person_id: "person-eu",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expected_amount: 1500.0,
    interest_amount: 0,
    paid_amount: 1500.0,
    scheduled_date: null,
    scheduled_transaction_id: null,
    is_credit_card: false,
    transaction_group_id: null,
    installment_number: null,
    total_installments: null,
  },
  {
    id: "trans-4",
    user_id: MOCK_USER_ID,
    type: "expense",
    amount: 120.00,
    description: "Restaurante",
    date: new Date().toISOString().split("T")[0],
    payment_status: "paid",
    income_category_id: null,
    expense_category_id: "cat-alimentacao",
    expense_type_id: "type-restaurante",
    person_id: "person-eu",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expected_amount: 1500.0,
    interest_amount: 0,
    paid_amount: 1500.0,
    scheduled_date: null,
    scheduled_transaction_id: null,
    is_credit_card: false,
    transaction_group_id: null,
    installment_number: null,
    total_installments: null,
  },
  {
    id: "trans-4",
    user_id: MOCK_USER_ID,
    type: "expense",
    amount: 80.00,
    description: "Lazer Cinema",
    date: new Date().toISOString().split("T")[0],
    payment_status: "paid",
    income_category_id: null,
    expense_category_id: "cat-lazer",
    expense_type_id: "type-lazer",
    person_id: "person-eu",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expected_amount: 1500.0,
    interest_amount: 0,
    paid_amount: 1500.0,
    scheduled_date: null,
    scheduled_transaction_id: null,
    is_credit_card: false,
    transaction_group_id: null,
    installment_number: null,
    total_installments: null,
  },


];

// 7. TRANSAÇÕES AGENDADAS
export const mockScheduledTransactions: TableRow<"scheduled_transactions">[] = [];

// 8. ORÇAMENTOS
export const mockBudgets: TableRow<"budgets">[] = [
  {
    id: "budget-1",
    user_id: MOCK_USER_ID,
    expense_category_id: "cat-alimentacao",
    expense_category_name: "Alimentação",
    limit_amount: 1000,
    alert_threshold: 80,
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
   {
    id: "budget-2",
    user_id: MOCK_USER_ID,
    expense_category_id: "cat-nubank",
    expense_category_name: "Nubank",
    limit_amount: 5000,
    alert_threshold: 80,
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

// 9. ANÚNCIOS DO SISTEMA
export const mockSystemAnnouncements: TableRow<"system_announcements">[] = [];