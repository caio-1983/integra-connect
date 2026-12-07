import React, { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * Month picker: ‹ [📅 novembro de 2026] › — arrows step a month, the label
 * opens a year grid of months. Months after `max` are disabled. Values are
 * 'YYYY-MM'.
 */

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const pad = (n: number) => String(n).padStart(2, '0');

export const currentMonth = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "novembro de 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} de ${y}`;
}

export const isMonth = (value: string | null): value is string => !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

const ARROW = 'inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40 disabled:hover:bg-transparent';

interface Props {
  value: string;
  onChange: (month: string) => void;
  max: string;
  /** Drawn as not selected (e.g. while a custom range is in use). */
  inactive?: boolean;
}

export const MonthPicker: React.FC<Props> = ({ value, onChange, max, inactive = false }) => {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(value.slice(0, 4)));
  const maxYear = Number(max.slice(0, 4));

  return (
    <div role="group" aria-label="Mês" className="flex h-11 items-center gap-0.5 rounded-xl border border-border bg-card px-1">
      <button type="button" aria-label="Mês anterior" onClick={() => onChange(addMonths(value, -1))} className={ARROW}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) setYear(Number(value.slice(0, 4)));
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Escolher mês, ${monthLabel(value)}`}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              inactive ? 'text-muted-foreground' : 'text-foreground'
            }`}
          >
            <CalendarDays className={`h-4 w-4 ${inactive ? '' : 'text-primary'}`} aria-hidden="true" />
            <span className="inline-block first-letter:uppercase">{monthLabel(value)}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[280px] p-4">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" aria-label="Ano anterior" onClick={() => setYear((y) => y - 1)} className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-accent">
              <ChevronLeft className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold text-foreground">{year}</span>
            <button
              type="button"
              aria-label="Próximo ano"
              disabled={year >= maxYear}
              onClick={() => setYear((y) => y + 1)}
              className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((name, i) => {
              const month = `${year}-${pad(i + 1)}`;
              const selected = !inactive && month === value;
              return (
                <button
                  key={month}
                  type="button"
                  disabled={month > max}
                  aria-pressed={selected}
                  onClick={() => { onChange(month); setOpen(false); }}
                  className={`flex h-10 items-center justify-center rounded-md text-sm transition-colors disabled:cursor-not-allowed disabled:text-muted-foreground/30 disabled:hover:bg-transparent ${
                    selected ? 'bg-primary font-bold text-primary-foreground hover:bg-primary/90' : 'text-foreground hover:bg-accent'
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => { onChange(max); setOpen(false); }}
              className="text-xs text-primary hover:underline"
            >
              Este mês
            </button>
          </div>
        </PopoverContent>
      </Popover>
      <button type="button" aria-label="Próximo mês" disabled={value >= max} onClick={() => onChange(addMonths(value, 1))} className={ARROW}>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

export default MonthPicker;
