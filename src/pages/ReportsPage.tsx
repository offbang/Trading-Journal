import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, FileJson, FileText, Printer, RotateCcw, Sparkles, Upload } from 'lucide-react';
import type { Account, DerivedTrade, Filters, GuardrailAlert, Profile } from '../types';
import { buildExportRows, buildJsonExport, downloadText, toCsv } from '../lib/csv';
import { todayKey } from '../lib/format';
import { ReportSheet } from '../components/ReportSheet';
import { PageHeader } from '../components/ui';

interface ReportsPageProps {
  filtered: DerivedTrade[];
  totalTradeCount: number;
  accounts: Account[];
  allGuardrailAlerts: GuardrailAlert[];
  profile: Profile;
  filters: Filters;
  timezone: string;
  baseCapital: number;
  onOpenImport: () => void;
  onResetFilters: () => void;
  onLoadSample: () => void;
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'account';
}

export function ReportsPage({
  filtered,
  totalTradeCount,
  accounts,
  allGuardrailAlerts,
  profile,
  filters,
  timezone,
  baseCapital,
  onOpenImport,
  onResetFilters,
  onLoadSample,
}: ReportsPageProps) {
  const [status, setStatus] = useState('');
  const generatedAt = useMemo(
    () => new Date().toISOString(),
    // A fresh timestamp whenever the report inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtered, filters, profile.name, profile.baseCurrency, timezone],
  );

  useEffect(() => {
    if (!status) return;
    const t = window.setTimeout(() => setStatus(''), 5000);
    return () => window.clearTimeout(t);
  }, [status]);

  const accountSlug = filters.accountId === 'all' ? 'all-accounts' : slug(accounts.find((a) => a.id === filters.accountId)?.name ?? 'account');
  const stamp = todayKey(timezone);
  const canExport = filtered.length > 0;

  const exportCsv = () => {
    if (!canExport) return;
    const rows = buildExportRows(filtered, timezone);
    downloadText(`copperline-${accountSlug}-${stamp}-trades.csv`, `\uFEFF${toCsv(rows)}`, 'text/csv;charset=utf-8');
    setStatus(`Exported ${filtered.length} filtered ${filtered.length === 1 ? 'trade' : 'trades'} to CSV.`);
  };

  const exportJson = () => {
    if (!canExport) return;
    const json = buildJsonExport(filtered, timezone);
    downloadText(`copperline-${accountSlug}-${stamp}-trades.json`, json, 'application/json;charset=utf-8');
    setStatus(`Exported ${filtered.length} filtered ${filtered.length === 1 ? 'trade' : 'trades'} to JSON, including raw CSV rows and notes.`);
  };

  const printReport = () => {
    setStatus('');
    window.print();
  };

  return (
    <div className="page-wrap print-area">
      <div className="no-print">
        <PageHeader
          eyebrow="Reports & export"
          title="A review you can share, not just a screen"
          subtitle="The mistake cost report ranks your most expensive habits. Guardrail alerts flag rule breaks on each account. Export the filtered trades as CSV or JSON, or print a clean A4 review for your mentor — your data stays yours."
          actions={
            <>
              <button type="button" className="btn btn-secondary btn-sm sm:btn" onClick={exportCsv} disabled={!canExport} title={canExport ? 'Download filtered trades as CSV' : 'No trades in this slice to export'}>
                <Download size={14} />
                Export CSV
              </button>
              <button type="button" className="btn btn-secondary btn-sm sm:btn" onClick={exportJson} disabled={!canExport} title={canExport ? 'Download filtered trades as JSON' : 'No trades in this slice to export'}>
                <FileJson size={14} />
                Export JSON
              </button>
              <button type="button" className="btn btn-primary btn-sm sm:btn" onClick={printReport} title="Print the review or save it as a PDF">
                <Printer size={15} />
                Print / Save PDF
              </button>
            </>
          }
        />

        <div className="mb-4 flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-[11.5px] leading-relaxed text-muted">
            <FileText size={15} className="mt-0.5 shrink-0 text-copperInk" />
            <span>
              <span className="font-semibold text-ink2">A4 print-ready review.</span> Press Print / Save PDF, then choose “Save as PDF” in your browser’s print dialog. Exports contain exactly the{' '}
              <span className="num font-semibold text-ink2">{filtered.length}</span> trades in the current filter slice; CSV keeps calculated fields, JSON also keeps the raw rows and notes.
            </span>
          </div>
          {status && (
            <span className="animate-fade-in flex shrink-0 items-center gap-1.5 rounded-full border border-win-border bg-winSoft px-3 py-1.5 text-[11px] font-semibold text-winInk">
              <CheckCircle2 size={13} /> {status}
            </span>
          )}
        </div>

        {!canExport && (
          <div className="mb-4 flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-display text-[14px] font-semibold text-ink">{totalTradeCount === 0 ? 'No trades to export yet' : 'No trades match the current filters'}</div>
              <p className="mt-0.5 text-[12px] text-muted">
                {totalTradeCount === 0
                  ? 'Import a CSV, add trades, or load the 30-trade demo workspace to unlock exports and a populated review. You can still print the empty review.'
                  : `CSV and JSON exports are disabled because this slice has no trades. Your ${totalTradeCount} trades are still in the workspace.`}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {totalTradeCount === 0 ? (
                <>
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenImport}>
                    <Upload size={14} /> Import CSV
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onLoadSample}>
                    <Sparkles size={14} className="text-tealInk" /> Load demo data
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilters}>
                  <RotateCcw size={14} /> Reset filters
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <ReportSheet
        filtered={filtered}
        accounts={accounts}
        allGuardrailAlerts={allGuardrailAlerts}
        profile={profile}
        filters={filters}
        timezone={timezone}
        baseCapital={baseCapital}
        generatedAt={generatedAt}
      />
    </div>
  );
}
