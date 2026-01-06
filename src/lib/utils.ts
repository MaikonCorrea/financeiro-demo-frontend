import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { addDays, isWeekend, format, subDays, setDate, isAfter, addMonths } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Calcula os feriados móveis brasileiros (Carnaval, Paixão de Cristo, Corpus Christi)
 * para um determinado ano, baseando-se na data da Páscoa.
 * @param year O ano para o qual calcular os feriados.
 * @returns Um array de strings com as datas dos feriados no formato "MM-dd".
 */
const getMovableHolidays = (year: number): string[] => {
  if (!year || isNaN(year)) {
    return [];
  }
  // Algoritmo de Meeus/Jones/Butcher para calcular o Domingo de Páscoa
  const getEasterSunday = (year: number): Date => {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    // Adiciona T12:00:00 para evitar problemas de fuso horário
    return new Date(year, month - 1, day, 12, 0, 0);
  };

  const easterSunday = getEasterSunday(year);

  // Segunda e Terça de Carnaval são 48 e 47 dias antes da Páscoa
  const carnivalMonday = subDays(easterSunday, 48);
  const carnivalTuesday = subDays(easterSunday, 47);
  // Sexta-feira Santa (Paixão de Cristo) é 2 dias antes da Páscoa
  const goodFriday = subDays(easterSunday, 2);
  // Corpus Christi é 60 dias depois da Páscoa
  const corpusChristi = addDays(easterSunday, 60);

  return [
    format(carnivalMonday, "MM-dd"),
    format(carnivalTuesday, "MM-dd"),
    format(goodFriday, "MM-dd"),
    format(corpusChristi, "MM-dd"),
  ];
};

export function getAdjustedWorkDay(date: Date): Date {
  // Feriados Nacionais Fixos
  const fixedHolidays = [
    "01-01", // Confraternização Universal
    "04-21", // Tiradentes
    "05-01", // Dia do Trabalho
    "09-07", // Independência do Brasil
    "10-12", // Nossa Senhora Aparecida
    "11-02", // Finados
    "11-15", // Proclamação da República
    "11-20", // Dia da Consciência Negra
    "12-25", // Natal
  ];

  let adjustedDate = new Date(date.valueOf()); // Clonar a data para não modificar a original

  if (isNaN(adjustedDate.getTime())) {
    return date;
  }

  let currentYear = adjustedDate.getFullYear();
  let allHolidays = [...fixedHolidays, ...getMovableHolidays(currentYear)];

  while (true) {
    // Se a data avançar para o próximo ano, recalcula os feriados móveis
    if (adjustedDate.getFullYear() !== currentYear) {
      currentYear = adjustedDate.getFullYear();
      allHolidays = [...fixedHolidays, ...getMovableHolidays(currentYear)];
    }

    const isWknd = isWeekend(adjustedDate);
    const formattedDate = format(adjustedDate, "MM-dd");
    const isHoliday = allHolidays.includes(formattedDate);

    if (!isWknd && !isHoliday) {
      return adjustedDate;
    }
    adjustedDate = addDays(adjustedDate, 1);
  }
}

/**
 * Formata a descrição para uma transação parcelada.
 * @param description A descrição base fornecida pelo usuário.
 * @param currentInstallment O número da parcela atual.
 * @param totalInstallments O número total de parcelas.
 * @param fallbackText O texto a ser usado se a descrição estiver vazia. O padrão é "Compra".
 * @returns A descrição formatada, ex: "Mercado (1/12)".
 */
export function formatInstallmentDescription(
  description: string | null | undefined,
  currentInstallment: number,
  totalInstallments: number,
  fallbackText: string = "Compra"
): string {
  const baseDesc = description?.trim() || fallbackText;
  return `${baseDesc} (${currentInstallment}/${totalInstallments})`;
}

// --- Novas Funções de Lógica de Cartão ---

interface CreditCardCategoryInfo {
  payment_day?: number | null;
  closing_days?: number | null;
}

/**
 * Calcula a data da primeira parcela de uma compra de cartão de crédito.
 * @param purchaseDate A data da compra.
 * @param category As informações da categoria do cartão (dia de pagamento e fechamento).
 * @returns Um objeto contendo a data da primeira parcela e o dia de pagamento.
 */
export function calculateFirstInstallmentDate(
  purchaseDate: Date,
  category: CreditCardCategoryInfo
): { firstInstallmentDate: Date; paymentDay: number } {
  // Regras de negócio para os padrões
  const paymentDay = category.payment_day || 10;
  const closingDays = category.closing_days != null ? category.closing_days : 7;

  // Garante que a data da compra está no meio-dia para evitar problemas de fuso horário
  const adjustedPurchaseDate = new Date(purchaseDate.getFullYear(), purchaseDate.getMonth(), purchaseDate.getDate(), 12, 0, 0);

  // Define a data base para o vencimento no mês da compra
  const firstPossibleDueDate = setDate(
    new Date(adjustedPurchaseDate.getFullYear(), adjustedPurchaseDate.getMonth(), 1),
    paymentDay
  );

  const closingDateForCurrentCycle = subDays(firstPossibleDueDate, closingDays);

  let firstInstallmentDate = firstPossibleDueDate;

  // Se a data da compra for posterior à data de fechamento, a primeira parcela vai para o próximo mês.
  if (isAfter(adjustedPurchaseDate, closingDateForCurrentCycle)) {
    firstInstallmentDate = addMonths(firstPossibleDueDate, 1);
  }

  return { firstInstallmentDate, paymentDay };
}


// Um tipo básico que inclui todas as propriedades necessárias para o agrupamento de compras.

type BaseTransactionForPurchaseGrouping = {
  id: string;
  transaction_group_id?: string | null;
  description: string | null;
  amount: number;
  total_installments?: number | null;
  occurrences?: number | null;
  is_active: boolean;
  installment_number?: number | null;
  start_date: string;
};

// A estrutura de uma compra agrupada

export interface GroupedPurchase<T extends BaseTransactionForPurchaseGrouping> {
  id: string;
  description: string;
  totalValue: number;
  remainingValue: number;
  installmentAmount: number;
  totalInstallments: number | null;
  currentInstallment: number | null;
  startDate: string | null;
  items: T[];
}

/**
 * Agrupa transações de cartão de crédito em "compras" completas.
 * @param transactions A lista de transações (parcelas) a serem agrupadas.
 * @returns Um array de compras agrupadas.
 */
export function groupCreditCardTransactions<T extends BaseTransactionForPurchaseGrouping>(
  transactions: T[]
): GroupedPurchase<T>[] {
  if (!transactions || transactions.length === 0) {
    return [];
  }

  const purchases: Record<string, GroupedPurchase<T>> = {};

  transactions.forEach((item) => {
    const key = item.transaction_group_id || item.id;
    if (!purchases[key]) {
      const rawDesc = item.description || "Sem descrição";
      const cleanDesc = rawDesc.replace(/\s*\(\d+\/\d+\)$/, "");
      purchases[key] = {
        id: key,
        description: cleanDesc,
        totalValue: 0, // Será calculado depois
        remainingValue: 0,
        installmentAmount: item.amount,
        totalInstallments: item.total_installments || item.occurrences || null,
        currentInstallment: null, // Será calculado depois
        startDate: null,
        items: [],
      };
    }
    purchases[key].items.push(item);

    if (item.is_active) {
      purchases[key].remainingValue += Number(item.amount);
    }

    if (item.start_date && (!purchases[key].startDate || new Date(item.start_date) < new Date(purchases[key].startDate!))) {
      purchases[key].startDate = item.start_date;
    }
  });

  // Pós-processamento para calcular valores totais e parcela atual
  return Object.values(purchases).map((purchase) => {
    // Soma o valor de todas as parcelas (ativas e inativas) para obter o total original
    purchase.totalValue = purchase.items.reduce((sum, i) => sum + i.amount, 0);

    const activeInstallments = purchase.items
      .filter((i) => i.is_active && i.installment_number)
      .map((i) => i.installment_number!);

    if (activeInstallments.length > 0) {
      purchase.currentInstallment = Math.min(...activeInstallments);
    } else {
      // Se não há parcelas ativas, considera que a última foi paga
      purchase.currentInstallment = purchase.totalInstallments;
    }

    return purchase;
  });
}
