import { createContext, useContext, useState, ReactNode, useMemo } from 'react';
import { format, startOfMonth, endOfMonth, subMonths, startOfYear, parse } from 'date-fns';
import { DateRange } from 'react-day-picker';

interface DateContextType {
  selectedMonth: string; // "yyyy-MM"
  setSelectedMonth: (month: string) => void;
  dateRange: DateRange | undefined;
  setDateRange: (range: DateRange | undefined) => void;
  setPresetRange: (preset: "thisMonth" | "lastMonth" | "thisYear") => void;
  currentMonthDate: Date; // Date object for the start of selectedMonth
}

const DateContext = createContext<DateContextType | undefined>(undefined);

export const DateProvider = ({ children }: { children: ReactNode }) => {
  const [selectedMonth, setSelectedMonthState] = useState<string>(format(new Date(), "yyyy-MM"));
  const [dateRange, setDateRangeState] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  });

  const currentMonthDate = useMemo(() => {
    return parse(selectedMonth, 'yyyy-MM', new Date());
  }, [selectedMonth]);

  const setPresetRange = (preset: "thisMonth" | "lastMonth" | "thisYear") => {
    const today = new Date();
    let newRange: DateRange = { from: undefined, to: undefined };
    if (preset === "thisMonth") {
      newRange = { from: startOfMonth(today), to: endOfMonth(today) };
    }
    if (preset === "lastMonth") {
      const lastMonthDate = subMonths(today, 1);
      newRange = { from: startOfMonth(lastMonthDate), to: endOfMonth(lastMonthDate) };
    }
    if (preset === "thisYear") {
      newRange = { from: startOfYear(today), to: endOfMonth(today) };
    }
    setDateRangeState(newRange);
    if (newRange.from) {
      setSelectedMonthState(format(newRange.from, "yyyy-MM"));
    }
  };

  const setSelectedMonth = (month: string) => {
    setSelectedMonthState(month);
    const newDate = parse(month, 'yyyy-MM', new Date());
    setDateRangeState({
      from: startOfMonth(newDate),
      to: endOfMonth(newDate),
    });
  };

  const setDateRange = (range: DateRange | undefined) => {
    setDateRangeState(range);
    if (range?.from) {
      setSelectedMonthState(format(range.from, "yyyy-MM"));
    }
  };

  const value = { selectedMonth, setSelectedMonth, dateRange, setDateRange, setPresetRange, currentMonthDate };

  return <DateContext.Provider value={value}>{children}</DateContext.Provider>;
};

export const useDate = () => {
  const context = useContext(DateContext);
  if (context === undefined) {
    throw new Error('useDate must be used within a DateProvider');
  }
  return context;
};