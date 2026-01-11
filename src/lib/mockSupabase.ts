import { 
  mockExpenseCategories, 
  mockIncomeCategories, 
  mockTransactions, 
  mockPeople,
  mockProfiles,
  mockExpenseTypes,
  mockBudgets,
  mockScheduledTransactions,
  mockSystemAnnouncements,
  MOCK_USER_ID
} from "@/data/mockData";

// Essa classe é o nosso "Bloco de Notas" inteligente
class MockQueryBuilder<T> {
  private shouldReturnSingle: boolean;
  private data: T[];
  
  constructor(data: T[]) {
    this.data = [...data];
    this.shouldReturnSingle = false;
  }

  // --- MÉTODOS SIMULADOS DO SUPABASE ---

  // 1. SELECT
  select(columns: string = '*') {
    return this;
  }

  // 2. SINGLE / MAYBESINGLE (Retorna objeto ao invés de array)
  single() {
    this.shouldReturnSingle = true;
    return this;
  }

  maybeSingle() {
    this.shouldReturnSingle = true;
    return this;
  }

  // 3. EQ (Filtro Igual)
  eq(column: string, value: any) {
    this.data = this.data.filter((item: any) => item[column] === value);
    return this;
  }

  // 4. ORDER (Ordenação)
  order(column: string, { ascending = true } = {}) {
    this.data.sort((a: any, b: any) => {
      if (a[column] < b[column]) return ascending ? -1 : 1;
      if (a[column] > b[column]) return ascending ? 1 : -1;
      return 0;
    });
    return this;
  }

  // 5. LIMIT
  limit(count: number) {
    this.data = this.data.slice(0, count);
    return this;
  }
  
  // 6. ILIKE (Busca de texto)
  ilike(column: string, pattern: string) {
    const cleanPattern = pattern.replace(/%/g, '').toLowerCase();
    this.data = this.data.filter((item: any) => {
      const value = String(item[column]).toLowerCase();
      return value.includes(cleanPattern);
    });
    return this;
  }

  // 7. FILTROS DE DATA
  gte(column: string, value: string) {
    this.data = this.data.filter((item: any) => item[column] >= value);
    return this;
  }

  lte(column: string, value: string) {
    this.data = this.data.filter((item: any) => item[column] <= value);
    return this;
  }

  // 8. INSERT (Simulado)
  insert(newData: any) {
    const items = Array.isArray(newData) ? newData : [newData];
    items.forEach(item => {
        if (!item.id) item.id = Math.random().toString(36).substr(2, 9);
        this.data.push(item);
    });
    return this;
  }

  // 9. UPDATE (Simulado - não persiste, mas evita crash)
  update(newData: any) {
    return this; // Apenas finge que atualizou
  }
  
  // 10. DELETE (Simulado)
  delete() {
    return this;
  }

  // 9. NOT (Negação) - Usado para filtrar nulos (.not('coluna', 'is', null))
  not(column: string, operator: string, value: any) {
    this.data = this.data.filter((item: any) => {
      const itemValue = item[column];

      // Caso específico: .not('coluna', 'is', null) -> Mantém se NÃO for nulo
      if (operator === 'is' && value === null) {
        return itemValue !== null && itemValue !== undefined;
      }

      // Caso genérico: .not('coluna', 'eq', valor) -> Mantém se for diferente
      if (operator === 'eq') {
        return itemValue !== value;
      }

      // Por segurança, se for um operador que não conhecemos, não filtra nada
      return true;
    });
    return this;
  }

  // --- A ENTREGA DOS DADOS (PROMISE) ---
  then(
    resolve: (res: { data: T[] | T | null; error: null }) => void, 
    reject: (err: any) => void
  ) {
    setTimeout(() => {
        // Lógica de Single vs Array corrigida e dentro do timeout
        const resultData = this.shouldReturnSingle 
            ? (this.data.length > 0 ? this.data[0] : null) 
            : this.data;
        
        resolve({ data: resultData, error: null });
    }, 100);
  }
}

// O Objeto principal que finge ser o client do Supabase
export const mockSupabase = {
  // O Roteador de Tabelas
  from: (table: string) => {
    switch (table) {
      case 'transactions': return new MockQueryBuilder(mockTransactions);
      case 'expense_categories': return new MockQueryBuilder(mockExpenseCategories);
      case 'income_categories': return new MockQueryBuilder(mockIncomeCategories);
      case 'people': return new MockQueryBuilder(mockPeople);
      case 'profiles': return new MockQueryBuilder(mockProfiles);
      case 'expense_types': return new MockQueryBuilder(mockExpenseTypes);
      case 'budgets': return new MockQueryBuilder(mockBudgets);
      case 'scheduled_transactions': return new MockQueryBuilder(mockScheduledTransactions);
      case 'system_announcements': return new MockQueryBuilder(mockSystemAnnouncements);
      default: 
        console.warn(`Tabela mock não encontrada: ${table}`);
        return new MockQueryBuilder([]);
    }
  },

  // Mock de Autenticação
  auth: {
    getSession: async () => ({
        data: { session: { user: { id: MOCK_USER_ID, email: 'demo@user.com' } } },
        error: null
    }),
    onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } }
    }),
    signInWithPassword: async () => ({ data: {}, error: null }),
    signOut: async () => ({ error: null }),
    signUp: async () => ({ data: {}, error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
  },

  // Mock de Realtime (Canais) - CORREÇÃO CRÍTICA DO LAYOUT
  channel: (name: string) => {
    const fakeChannel = {
      on: (event: any, filter: any, callback: any) => fakeChannel,
      subscribe: () => fakeChannel,
      unsubscribe: () => Promise.resolve(),
    };
    return fakeChannel;
  },

  removeChannel: (channel: any) => {
    return Promise.resolve();
  },
  
  // Mock de RPC (Stored Procedures)
  rpc: (functionName: string, args: any) => {
    console.log(`RPC chamada: ${functionName}`, args);
    return Promise.resolve({ data: { success: true }, error: null });
  }
};

export { mockSupabase as supabase };