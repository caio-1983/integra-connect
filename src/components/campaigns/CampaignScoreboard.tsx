import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/services/api';
import { fetchCampaigns } from '@/services/attributionService';
import type { Period } from '@/services/analyticsService';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fetchScoreboardLeads, fetchScoreboardWins, type CampaignLead } from '@/services/campaignScoreboardService';
import { invalidateReport, loadReport } from '@/components/results/useReport';
import { ScoreboardView, type ScoreboardMode } from '@/components/campaigns/ScoreboardView';
import { MonthPicker, currentMonth, isMonth, monthLabel } from '@/components/campaigns/MonthPicker';

/**
 * "Qual anúncio vale a pena manter?" — loads, for the chosen month or date
 * range, every lead a Meta ad (or a named origin without an ad) brought and
 * what happened to each, and hands it to ScoreboardView. Ads need no setup:
 * name, status and creation date come from the Meta catalog.
 *
 * The period lives in the URL (?mes=2026-11, or ?de=2026-01-01&ate=2026-11-30
 * for a custom range), so a link opens the same view.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** 'YYYY-MM-DD' as local midnight, or null when not a valid date. */
function parseDay(value: string | null): Date | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) || ymd(d) !== value ? null : d;
}
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

function monthPeriod(value: string): Period {
  const [y, m] = value.split('-').map(Number);
  const from = new Date(y, m - 1, 1);
  const to = new Date(y, m, 1);
  return { from, to, prevFrom: new Date(y, m - 2, 1), prevTo: from, label: monthLabel(value) };
}

/** Both ends included: "até 15/11" counts the whole 15th. */
function rangePeriod(fromDay: Date, toDay: Date): Period {
  const to = new Date(toDay.getFullYear(), toDay.getMonth(), toDay.getDate() + 1);
  const length = to.getTime() - fromDay.getTime();
  return {
    from: fromDay,
    to,
    prevFrom: new Date(fromDay.getTime() - length),
    prevTo: fromDay,
    label: `de ${shortDate.format(fromDay)} a ${shortDate.format(toDay)}`,
  };
}

/** "em setembro de 2026" / "de 01/11/2026 a 15/11/2026" — ready for a sentence. */
const inPeriod = (label: string) => (label.startsWith('de ') ? label : `em ${label}`);

/**
 * Everything the scoreboard needs for one period, fetched in parallel. The
 * campaign list only names the no-ad origins, so leads and wins don't wait on
 * it — names are applied once everything is back.
 */
async function fetchScoreboard(period: Period) {
  const noNames = new Map<string, string>();
  const [c, reasons, l, w] = await Promise.all([
    fetchCampaigns(), api.fetchLossReasons(), fetchScoreboardLeads(period, noNames), fetchScoreboardWins(period, noNames),
  ]);
  const names = new Map(c.map((x) => [x.id, x.name]));
  const named = (lead: CampaignLead): CampaignLead =>
    lead.campaignId && names.has(lead.campaignId) ? { ...lead, campaignName: names.get(lead.campaignId)! } : lead;
  return {
    lossLabels: new Map(reasons.map((r) => [r.key, r.label])),
    leads: l.map(named),
    wins: w.map(named),
  };
}

export const CampaignScoreboard: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const thisMonth = currentMonth();
  const mesParam = params.get('mes');
  const month = isMonth(mesParam) && mesParam <= thisMonth ? mesParam : thisMonth;
  const custom = params.has('de') || params.has('ate');
  // The date fields keep what is typed; the URL only gets a complete range.
  const [range, setRange] = useState(() => ({
    from: params.get('de') ?? `${month}-01`,
    to: params.get('ate') ?? ymd(new Date()),
  }));

  const period = useMemo(() => {
    if (custom) {
      const from = parseDay(range.from);
      const to = parseDay(range.to);
      if (from && to && from <= to) return rangePeriod(from, to);
    }
    // Half-typed or inverted dates keep showing the month until they make sense.
    return monthPeriod(month);
  }, [custom, range, month]);

  const pickMonth = (value: string) => setParams((p) => {
    const next = new URLSearchParams(p);
    next.delete('de');
    next.delete('ate');
    if (value === thisMonth) next.delete('mes'); else next.set('mes', value);
    return next;
  }, { replace: true });

  const updateRange = (patch: Partial<typeof range>) => {
    const next = { ...range, ...patch };
    setRange(next);
    const from = parseDay(next.from);
    const to = parseDay(next.to);
    if (!from || !to || from > to) return;
    setParams((p) => {
      const q = new URLSearchParams(p);
      q.set('de', next.from);
      q.set('ate', next.to);
      return q;
    }, { replace: true });
  };

  const openCustom = () => {
    const next = { from: `${month}-01`, to: ymd(new Date(Math.min(monthPeriod(month).to.getTime() - 1, Date.now()))) };
    setRange(next);
    setParams((p) => {
      const q = new URLSearchParams(p);
      q.set('de', next.from);
      q.set('ate', next.to);
      return q;
    }, { replace: true });
  };

  // Lives here, not in the view: the view remounts on every period change and
  // comparing months must keep the reading the user picked.
  const [mode, setMode] = useState<ScoreboardMode>('sales');
  const [lossLabels, setLossLabels] = useState<Map<string, string>>(new Map());
  const [leads, setLeads] = useState<CampaignLead[]>([]);
  const [wins, setWins] = useState<CampaignLead[]>([]);
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');

  const load = useCallback(async (force = false) => {
    if (force) invalidateReport('scoreboard');
    setStatus('loading');
    try {
      const data = await loadReport('scoreboard', fetchScoreboard, period);
      setLossLabels(data.lossLabels);
      setLeads(data.leads);
      setWins(data.wins);
      setStatus('ready');
    } catch (error) {
      console.error('[campaigns] Error loading scoreboard:', error);
      setStatus('failed');
    }
  }, [period]);

  useEffect(() => { void load(); }, [load]);

  return (
    <ScoreboardView
      key={period.label}
      leads={leads}
      wins={wins}
      lossLabels={lossLabels}
      period={period}
      periodText={inPeriod(period.label)}
      mode={mode}
      onModeChange={setMode}
      status={status}
      onRetry={() => void load(true)}
      periodControl={(
        <div className="flex flex-wrap items-end gap-2">
          <MonthPicker value={month} onChange={pickMonth} max={thisMonth} inactive={custom} />
          <button
            type="button"
            aria-pressed={custom}
            onClick={() => (custom ? pickMonth(month) : openCustom())}
            className={`h-11 px-3.5 rounded-xl border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              custom
                ? 'bg-primary-subtle text-primary-subtle-foreground border-transparent font-semibold'
                : 'bg-card text-foreground border-border hover:bg-accent'
            }`}
          >
            Período personalizado
          </button>
          {custom && (
            <>
              <div className="flex flex-col gap-1">
                <Label htmlFor="scoreboard-from" className="text-xs text-muted-foreground">De</Label>
                <Input
                  id="scoreboard-from"
                  type="date"
                  className="h-11 w-auto"
                  value={range.from}
                  max={range.to}
                  onChange={(e) => updateRange({ from: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="scoreboard-to" className="text-xs text-muted-foreground">Até</Label>
                <Input
                  id="scoreboard-to"
                  type="date"
                  className="h-11 w-auto"
                  value={range.to}
                  min={range.from}
                  max={ymd(new Date())}
                  onChange={(e) => updateRange({ to: e.target.value })}
                />
              </div>
            </>
          )}
        </div>
      )}
    />
  );
};

export default CampaignScoreboard;
