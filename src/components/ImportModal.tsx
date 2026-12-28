import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardPaste,
  FileSpreadsheet,
  History,
  Info,
  PlusCircle,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { Account, ImportRecord, Side, Trade } from '../types';
import {
  FIELD_DEFS,
  buildExampleCsv,
  detectMapping,
  emptyMapping,
  missingRequiredFields,
  parseDelimitedCsv,
  previewMappedRows,
  reconstructImport,
  type ImportResult,
  type MappableField,
  type Mapping,
  type ParsedCsv,
} from '../lib/csv';
import { estimateGrossPnl } from '../lib/analytics';
import {
  cleanSymbol,
  formatDateTime,
  money,
  normalizeTag,
  nowLocalInput,
  round,
  todayKey,
  zonedDateTimeToIso,
} from '../lib/format';
import { ImportHistory } from './ImportHistory';
import { Modal, Segmented, cx } from './ui';

export type ImportTab = 'smart' | 'manual' | 'history';

export interface CommitImportPayload {
  result: ImportResult;
  accountId: string;
  fileName: string;
  source: 'csv' | 'paste';
  importId: string;
  now: string;
}

interface ManualForm {
  symbol: string;
  side: Side;
  lots: string;
  open: string;
  close: string;
  entry: string;
  sl: string;
  tp: string;
  exit: string;
  commission: string;
  swap: string;
  pnl: string;
  setup: string;
  mistake: string;
}

function emptyManual(tz: string): ManualForm {
  return {
    symbol: '',
    side: 'BUY',
    lots: '0.10',
    open: nowLocalInput(tz, -120),
    close: nowLocalInput(tz, -30),
    entry: '',
    sl: '',
    tp: '',
    exit: '',
    commission: '-3.50',
    swap: '0.00',
    pnl: '',
    setup: '',
    mistake: '',
  };
}

function StatTile({ label, value, tone, hint }: { label: string; value: number | string; tone: 'copper' | 'teal' | 'neutral' | 'loss'; hint?: string }) {
  const color =
    tone === 'copper'
      ? 'border-copperBorder bg-copperSoft text-copperInk'
      : tone === 'teal'
        ? 'border-tealBorder bg-teal-soft text-tealInk'
        : tone === 'loss'
          ? 'border-lossBorder bg-lossSoft text-lossInk'
          : 'border-line bg-panel2 text-muted';
  return (
    <div className="rounded-[10px] border border-line bg-panel2/50 px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num text-[22px] font-semibold leading-none text-ink">{value}</span>
        {hint && <span className={cx('rounded-full border px-1.5 py-px text-[9.5px] font-semibold', color)}>{hint}</span>}
      </div>
    </div>
  );
}

export function ImportModal({
  open,
  onClose,
  accounts,
  activeAccountId,
  defaultAccountId,
  initialTab = 'smart',
  trades,
  timezone,
  imports,
  onCommitImport,
  onAddManualTrade,
  onUndoImport,
}: {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  activeAccountId: string;
  defaultAccountId?: string | null;
  initialTab?: ImportTab;
  trades: Trade[];
  timezone: string;
  imports: ImportRecord[];
  onCommitImport: (payload: CommitImportPayload) => void;
  onAddManualTrade: (trade: Trade) => void;
  onUndoImport: (importId: string) => void;
}) {
  const [tab, setTab] = useState<ImportTab>(initialTab);
  const [targetAccountId, setTargetAccountId] = useState('');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [origin, setOrigin] = useState<'upload' | 'paste' | 'example'>('paste');
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [session, setSession] = useState<{ importId: string; now: string } | null>(null);
  const [manual, setManual] = useState<ManualForm>(() => emptyManual(timezone));
  const [manualError, setManualError] = useState('');
  const [estimateNote, setEstimateNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset the whole dialog whenever it opens.
  useEffect(() => {
    if (!open) return;
    setTab(initialTab ?? 'smart');
    setRawText('');
    setFileName('');
    setOrigin('paste');
    setParsed(null);
    setMapping(null);
    setMappingOpen(false);
    setSourceError('');
    setDragOver(false);
    setSession(null);
    setManual(emptyManual(timezone));
    setManualError('');
    setEstimateNote('');
    const preferred = [defaultAccountId, activeAccountId, accounts[0]?.id].find((id) => id && accounts.some((a) => a.id === id));
    setTargetAccountId(preferred ?? accounts[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the target valid if accounts change.
  useEffect(() => {
    if (open && !accounts.some((a) => a.id === targetAccountId)) {
      setTargetAccountId(accounts[0]?.id ?? '');
    }
  }, [open, accounts, targetAccountId]);

  const parsedReady = Boolean(parsed && mapping && session);
  const requiredMissing = useMemo(() => (mapping ? missingRequiredFields(mapping) : []), [mapping]);
  const matchedFields = useMemo(() => (mapping ? FIELD_DEFS.filter((f) => Boolean(mapping[f.key])).length : 0), [mapping]);

  const result = useMemo<ImportResult | null>(() => {
    if (!parsed || !mapping || !session) return null;
    if (requiredMissing.length > 0) return null;
    return reconstructImport(parsed.rows, mapping, {
      accountId: targetAccountId,
      existingTrades: trades,
      source: origin === 'upload' ? 'csv' : 'paste',
      importId: session.importId,
      now: session.now,
    });
  }, [parsed, mapping, session, requiredMissing.length, targetAccountId, trades, origin]);

  const previewRows = useMemo(() => (parsed && mapping ? previewMappedRows(parsed.rows, mapping, 4) : []), [parsed, mapping]);

  const resetSource = () => {
    setParsed(null);
    setMapping(null);
    setMappingOpen(false);
    setSession(null);
  };

  const parseText = (text: string, name: string, kind: 'upload' | 'paste' | 'example') => {
    setSourceError('');
    try {
      const p = parseDelimitedCsv(text);
      const m = detectMapping(p.headers);
      setParsed(p);
      setMapping(m);
      setOrigin(kind);
      setFileName(name);
      setSession({ importId: `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, now: new Date().toISOString() });
      setMappingOpen(missingRequiredFields(m).length > 0);
    } catch (err) {
      setParsed(null);
      setMapping(null);
      setSession(null);
      setSourceError(err instanceof Error ? err.message : 'The CSV could not be read.');
    }
  };

  const readFile = (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      setSourceError('That file is larger than 8 MB. Split the export into smaller files.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      setRawText(text);
      parseText(text, file.name, 'upload');
    };
    reader.onerror = () => setSourceError('The file could not be read. Try again or paste the rows instead.');
    reader.readAsText(file);
  };

  const useExample = () => {
    const example = buildExampleCsv();
    setRawText(example);
    parseText(example, 'Example-trades.csv', 'example');
  };

  const reviewPasted = () => {
    if (!rawText.trim()) return;
    const name = origin === 'upload' && fileName ? fileName : origin === 'example' ? 'Example-trades.csv' : 'Pasted-trades.csv';
    parseText(rawText, name, origin === 'upload' ? 'upload' : origin === 'example' ? 'example' : 'paste');
  };

  const setMapped = (key: MappableField, header: string) => {
    setMapping((m) => (m ? { ...m, [key]: header } : m));
  };

  const handleCommit = () => {
    if (!result || !session || requiredMissing.length > 0) return;
    if (result.addedCount === 0 && result.mergedCount === 0) return;
    onCommitImport({
      result,
      accountId: targetAccountId,
      fileName: fileName || (origin === 'upload' ? 'Imported trades.csv' : 'Pasted-trades.csv'),
      source: origin === 'upload' ? 'csv' : 'paste',
      importId: session.importId,
      now: session.now,
    });
    onClose();
  };

  /* ------------------------- Manual entry ------------------------- */

  const setManualField = (key: keyof ManualForm, value: string) => {
    setManual((prev) => ({ ...prev, [key]: value }));
    setEstimateNote('');
  };

  const manualAccount = accounts.find((a) => a.id === targetAccountId) ?? accounts[0];

  const estimatePnl = () => {
    setManualError('');
    const symbol = cleanSymbol(manual.symbol);
    const lots = Number(manual.lots);
    const entry = Number(manual.entry);
    const exit = Number(manual.exit);
    if (!symbol || !Number.isFinite(lots) || lots <= 0 || !Number.isFinite(entry) || entry <= 0 || !Number.isFinite(exit) || exit <= 0) {
      setManualError('Fill in symbol, lots, entry price and exit price before estimating P&L.');
      return;
    }
    const commission = Number(manual.commission) || 0;
    const swap = Number(manual.swap) || 0;
    const currency = manualAccount?.currency ?? 'USD';
    const gross = estimateGrossPnl(symbol, manual.side, lots, entry, exit, currency);
    const net = round(gross + commission + swap, 2);
    setManual((prev) => ({ ...prev, pnl: String(net) }));
    setEstimateNote(`Estimated gross ${money(gross, currency)} with costs = net ${money(net, currency)}. Edit it if your broker shows a different figure.`);
  };

  const saveManual = () => {
    setManualError('');
    const account = accounts.find((a) => a.id === targetAccountId);
    if (!account) {
      setManualError('Choose an account for this trade.');
      return;
    }
    const rawSymbol = manual.symbol.trim().toUpperCase();
    const symbol = cleanSymbol(rawSymbol);
    if (!symbol) {
      setManualError('Symbol is required, e.g. EURUSD.');
      return;
    }
    const lots = Number(manual.lots);
    if (!Number.isFinite(lots) || lots <= 0) {
      setManualError('Lots must be a number above zero.');
      return;
    }
    const openTime = zonedDateTimeToIso(manual.open.slice(0, 10), manual.open.slice(11, 16), timezone);
    const closeTime = zonedDateTimeToIso(manual.close.slice(0, 10), manual.close.slice(11, 16), timezone);
    if (!openTime || !closeTime) {
      setManualError('Enter a valid open and close time.');
      return;
    }
    if (new Date(closeTime).getTime() < new Date(openTime).getTime()) {
      setManualError('Close time must be at or after the open time.');
      return;
    }
    const entry = Number(manual.entry);
    const exit = Number(manual.exit);
    if (!Number.isFinite(entry) || entry <= 0) {
      setManualError('Entry price must be a number above zero.');
      return;
    }
    if (!Number.isFinite(exit) || exit <= 0) {
      setManualError('Exit price must be a number above zero.');
      return;
    }
    const pnl = Number(manual.pnl);
    if (manual.pnl.trim() === '' || !Number.isFinite(pnl)) {
      setManualError('Net P&L is required. Enter it as shown by your broker, or use “Estimate from prices”.');
      return;
    }
    let initialSl: number | null = null;
    if (manual.sl.trim() !== '') {
      const sl = Number(manual.sl);
      if (!Number.isFinite(sl) || sl <= 0) {
        setManualError('Initial stop loss must be empty or a number above zero.');
        return;
      }
      initialSl = sl;
    }
    let takeProfit: number | null = null;
    if (manual.tp.trim() !== '') {
      const tp = Number(manual.tp);
      if (!Number.isFinite(tp) || tp <= 0) {
        setManualError('Take profit must be empty or a number above zero.');
        return;
      }
      takeProfit = tp;
    }
    const commission = Number(manual.commission) || 0;
    const swap = Number(manual.swap) || 0;
    const now = new Date().toISOString();
    const id = `MAN-${Date.now().toString(36).toUpperCase()}`;
    const setupTag = normalizeTag(manual.setup);
    const mistakeTag = normalizeTag(manual.mistake);
    const raw: Record<string, string> = {
      trade_id: id,
      symbol: rawSymbol,
      side: manual.side,
      lots: String(lots),
      open_time: openTime,
      close_time: closeTime,
      entry_price: String(entry),
      initial_sl: initialSl === null ? '' : String(initialSl),
      take_profit: takeProfit === null ? '' : String(takeProfit),
      exit_price: String(exit),
      commission: String(commission),
      swap: String(swap),
      pnl_net: String(round(pnl, 2)),
      setup_tag: setupTag,
      mistake_tag: mistakeTag || 'none',
      mae: '',
      mfe: '',
    };
    const trade: Trade = {
      id,
      accountId: account.id,
      symbol,
      rawSymbol,
      side: manual.side,
      lots,
      openTime,
      closeTime,
      entryPrice: entry,
      exitPrice: exit,
      initialSl,
      takeProfit,
      commission: round(commission, 4),
      swap: round(swap, 4),
      pnlNet: round(pnl, 2),
      setupTag,
      mistakeTag,
      mae: null,
      mfe: null,
      raw,
      rawRows: [raw],
      source: 'manual',
      notes: { why: '', felt: '', differently: '' },
      mood: null,
      rules: {},
      screenshots: [],
      createdAt: now,
      updatedAt: now,
    };
    onAddManualTrade(trade);
    onClose();
  };

  /* --------------------------- Render ----------------------------- */

  const tabDefs: { id: ImportTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'smart', label: 'Smart CSV import', icon: Upload },
    { id: 'manual', label: 'Manual entry', icon: PlusCircle },
    { id: 'history', label: 'Import history', icon: History, badge: imports.length },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import & add trades"
      subtitle="Bring broker data in, paste raw rows, or log a trade by hand. Everything recalculates on import."
      icon={<Upload size={18} />}
      size="xl"
      bodyClassName="px-5 py-4 sm:px-6 sm:py-5"
    >
      {/* Tabs */}
      <div className="mb-4 flex items-center gap-1 overflow-x-auto border-b border-line no-scrollbar">
        {tabDefs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cx(
                '-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 pb-2.5 pt-1 text-[12.5px] font-semibold transition-colors',
                active ? 'border-copper text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              <Icon size={14.5} className={active ? 'text-copperInk' : ''} />
              {t.label}
              {t.badge !== undefined && t.badge > 0 && (
                <span className={cx('rounded-full px-1.5 py-px text-[10px] font-semibold', active ? 'bg-copper-soft text-copperInk' : 'bg-panel3 text-muted')}>{t.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {tab !== 'history' && (
        <div className="mb-4 flex flex-col gap-2 rounded-[10px] border border-line bg-panel2/60 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="eyebrow !text-[9.5px]">Import into account</div>
            <div className="mt-0.5 text-[11px] text-muted">
              {tab === 'smart' ? 'Duplicates are checked inside this account only.' : 'The trade will appear only inside this account.'}
            </div>
          </div>
          <select
            aria-label="Target account"
            className="field field-sm sm:w-[250px]"
            value={targetAccountId}
            onChange={(e) => setTargetAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.type}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* ------------------------- SMART IMPORT ------------------------- */}
      {tab === 'smart' && !parsedReady && (
        <div className="space-y-4">
          {sourceError && (
            <div className="flex items-start gap-2.5 rounded-[10px] border border-lossBorder bg-lossSoft px-3.5 py-3 text-[12px] leading-relaxed text-lossInk">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">We could not read that CSV</div>
                <div className="mt-0.5 opacity-90">{sourceError}</div>
              </div>
            </div>
          )}

          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) readFile(f);
            }}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-8 text-center transition-all duration-150 sm:py-10',
              dragOver ? 'border-copper bg-copperSoft' : 'border-lineStrong bg-panel2/40 hover:border-copperBorder hover:bg-panel2',
            )}
          >
            <span className={cx('flex h-12 w-12 items-center justify-center rounded-xl border transition-colors', dragOver ? 'border-copper bg-copper text-[#1b1208]' : 'border-line bg-panel text-copperInk')}>
              <Upload size={22} />
            </span>
            <div className="mt-3.5 font-display text-[15px] font-semibold text-ink">
              {dragOver ? 'Drop to read this CSV' : 'Drop your broker CSV here'}
            </div>
            <div className="mt-1 text-[12px] text-muted">
              or <span className="font-semibold text-copperInk underline underline-offset-2">browse files</span> · .csv, .tsv or .txt up to 8 MB
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {['MT4 / MT5', 'cTrader', 'TradingView', 'Prop-firm reports'].map((s) => (
                <span key={s} className="pill pill-neutral !text-[10px]">
                  {s}
                </span>
              ))}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readFile(f);
                e.target.value = '';
              }}
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">or paste raw CSV</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <div>
            <textarea
              aria-label="Paste raw CSV rows"
              className="field min-h-[168px] w-full resize-y !font-mono !text-[11.5px] !leading-relaxed"
              placeholder={'trade_id,symbol,side,lots,open_time,close_time,entry_price,initial_sl,exit_price,commission,swap,pnl_net,setup_tag,mistake_tag\nMT5-884120,EURUSD,BUY,0.50,2026-11-12T08:15:00Z,2026-11-12T10:42:00Z,1.08420,1.08120,1.09020,-3.50,0.00,296.50,london_sweep,none'}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (origin !== 'paste') setOrigin('paste');
              }}
              spellCheck={false}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="btn btn-ghost btn-sm px-2 text-muted" onClick={useExample}>
                <ClipboardPaste size={13} />
                Use example CSV
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={reviewPasted} disabled={!rawText.trim()}>
                Review &amp; map columns
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-[10px] border border-line bg-panel2/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
            <Info size={15} className="mt-0.5 shrink-0 text-tealInk" />
            <div>
              Columns are detected automatically, including broker names like <span className="num text-ink2">Position ID</span>, <span className="num text-ink2">Volume</span> or{' '}
              <span className="num text-ink2">Profit</span>. Suffixes such as <span className="num text-ink2">EURUSD.pro</span> are cleaned for analysis, original values stay in the raw row. Timestamps
              without an offset are read as UTC broker server time, then shown in <span className="font-medium text-ink2">{timezone}</span>.
            </div>
          </div>
        </div>
      )}

      {tab === 'smart' && parsedReady && parsed && mapping && session && (
        <div className="space-y-4">
          {/* File summary */}
          <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/60 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="icon-tile !h-9 !w-9 !rounded-lg !text-tealInk">
                <FileSpreadsheet size={16} />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-ink">{fileName}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                  <span>{parsed.rows.length} data rows</span>
                  <span className="text-faint">·</span>
                  <span>{parsed.headers.length} columns</span>
                  <span className="text-faint">·</span>
                  <span>delimiter “{parsed.delimiter === '\t' ? 'tab' : parsed.delimiter}”</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm shrink-0"
              onClick={() => {
                resetSource();
                setSourceError('');
              }}
            >
              <ArrowLeft size={13} />
              Choose another file
            </button>
          </div>

          {/* Missing required fields */}
          {requiredMissing.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-[10px] border border-lossBorder bg-lossSoft px-3.5 py-3 text-[12px] leading-relaxed text-lossInk">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">Map the required columns to continue</div>
                <div className="mt-0.5 opacity-90">
                  Missing:{' '}
                  {requiredMissing.map((k) => FIELD_DEFS.find((f) => f.key === k)?.label ?? k).join(', ')}. Open Column mapping below and choose the matching header for each one.
                </div>
              </div>
            </div>
          )}

          {/* Column mapping */}
          <div className="overflow-hidden rounded-[10px] border border-line">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 bg-panel2/70 px-3.5 py-3 text-left transition-colors hover:bg-panel2"
              onClick={() => setMappingOpen((v) => !v)}
              aria-expanded={mappingOpen}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-semibold text-ink">Column mapping</span>
                <span className={cx('pill !text-[10px]', requiredMissing.length > 0 ? 'pill-mistake' : 'pill-teal')}>
                  {requiredMissing.length > 0 ? `${requiredMissing.length} required missing` : 'All required matched'}
                </span>
                <span className="text-[11px] text-muted">
                  {matchedFields} of {FIELD_DEFS.length} fields auto-detected
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="hidden text-[11px] text-muted sm:inline">{mappingOpen ? 'Hide' : 'Review or change'}</span>
                <ChevronDown size={15} className={cx('text-faint transition-transform', mappingOpen && 'rotate-180')} />
              </span>
            </button>
            {mappingOpen && (
              <div className="border-t border-line bg-panel px-3.5 py-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    Each calculator field can read any CSV column. Leave optional fields on “Ignore” if your export does not include them.
                  </p>
                  <button type="button" className="btn btn-ghost btn-sm px-2 text-muted" onClick={() => setMapping(detectMapping(parsed.headers))}>
                    <RotateCcw size={12} />
                    Re-detect
                  </button>
                </div>
                <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                  {FIELD_DEFS.map((field) => {
                    const current = mapping[field.key];
                    const isMissing = field.required && !current;
                    return (
                      <label key={field.key} className="block min-w-0" title={field.hint}>
                        <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-muted">
                          {field.label}
                          {field.required && <span className={isMissing ? 'text-lossInk' : 'text-copperInk'}>*</span>}
                          {!field.required && <span className="text-[10px] text-faint">optional</span>}
                        </span>
                        <select
                          className={cx('field field-sm !h-8 w-full text-[11.5px]', isMissing && '!border-lossBorder')}
                          value={current}
                          onChange={(e) => setMapped(field.key, e.target.value)}
                        >
                          <option value="">— Ignore —</option>
                          {parsed.headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-panel2/60 px-3 py-2 text-[11px] leading-relaxed text-muted">
                  <Info size={13} className="mt-0.5 shrink-0 text-tealInk" />
                  Original CSV values are stored untouched in each trade. Calculated fields (gross P&amp;L, R-multiple, session, duration) are derived from them, so every number stays auditable.
                </div>
              </div>
            )}
          </div>

          {/* Result summary */}
          {result && (
            <>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <StatTile label="New trades" value={result.addedCount} tone="teal" hint={result.addedCount > 0 ? 'ready' : undefined} />
                <StatTile label="Partial fills merged" value={result.mergedCount} tone="copper" hint={result.mergedCount > 0 ? 'position ID match' : undefined} />
                <StatTile label="Duplicates skipped" value={result.duplicateCount} tone="neutral" hint={result.duplicateCount > 0 ? 'trade ID exists' : undefined} />
                <StatTile label="Rows skipped" value={result.skippedCount} tone={result.skippedCount > 0 ? 'loss' : 'neutral'} hint={result.skippedCount > 0 ? 'check errors' : undefined} />
              </div>

              {result.errors.length > 0 && (
                <div className="rounded-[10px] border border-lossBorder bg-lossSoft px-3.5 py-3 text-[11.5px] leading-relaxed text-lossInk">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle size={14} /> {result.errors.length} row{result.errors.length === 1 ? '' : 's'} will be skipped
                  </div>
                  <ul className="mt-1.5 space-y-0.5 pl-5 opacity-90" style={{ listStyleType: 'disc' }}>
                    {result.errors.slice(0, 5).map((e) => (
                      <li key={`${e.row}-${e.message}`}>
                        Row {e.row}: {e.message}
                      </li>
                    ))}
                    {result.errors.length > 5 && <li>…and {result.errors.length - 5} more.</li>}
                  </ul>
                </div>
              )}

              {/* Raw preview */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold text-ink">Source preview</div>
                  <div className="text-[11px] text-muted">First {previewRows.length} of {parsed.rows.length} rows · values as written in the file</div>
                </div>
                <div className="overflow-x-auto rounded-[10px] border border-line">
                  <table className="data-table min-w-[760px]">
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Open time</th>
                        <th>Pair</th>
                        <th>Side</th>
                        <th className="!text-right">Lots</th>
                        <th className="!text-right">Entry → Exit</th>
                        <th className="!text-right">Net P&amp;L</th>
                        <th>Setup</th>
                        <th>Mistake</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row) => (
                        <tr key={row.row}>
                          <td className="num text-faint">{row.row}</td>
                          <td className="num text-muted">{row.values.open_time ?? '—'}</td>
                          <td className="num font-semibold text-ink">{row.values.symbol ?? '—'}</td>
                          <td>
                            <span className={cx('pill !text-[10px]', /sell|short/i.test(row.values.side ?? '') ? 'pill-loss' : 'pill-win')}>
                              {row.values.side ?? '—'}
                            </span>
                          </td>
                          <td className="num !text-right">{row.values.lots ?? '—'}</td>
                          <td className="num !text-right text-muted">
                            {row.values.entry_price ?? '—'} → {row.values.exit_price ?? '—'}
                          </td>
                          <td className="num !text-right font-semibold text-ink">{row.values.pnl_net ?? '—'}</td>
                          <td>{row.values.setup_tag ? <span className="pill pill-teal !text-[10px]">{row.values.setup_tag}</span> : <span className="text-faint">—</span>}</td>
                          <td>
                            {row.values.mistake_tag && !/^(none|no|n\/a|-)$/i.test(row.values.mistake_tag) ? (
                              <span className="pill pill-mistake !text-[10px]">{row.values.mistake_tag}</span>
                            ) : (
                              <span className="text-faint">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {previewRows.length === 0 && (
                        <tr>
                          <td colSpan={9} className="!py-6 text-center text-muted">
                            Nothing to preview.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Importing into <span className="font-semibold text-ink">{accounts.find((a) => a.id === targetAccountId)?.name ?? 'account'}</span>. Existing trade IDs are never overwritten; matching position IDs merge as partial fills.
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMappingOpen(true)}>
                    Edit mapping
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm sm:btn"
                    onClick={handleCommit}
                    disabled={result.addedCount === 0 && result.mergedCount === 0}
                  >
                    <Check size={15} />
                    {result.addedCount > 0 && result.mergedCount > 0
                      ? `Import ${result.addedCount} & merge ${result.mergedCount}`
                      : result.addedCount > 0
                        ? `Import ${result.addedCount} trade${result.addedCount === 1 ? '' : 's'}`
                        : result.mergedCount > 0
                          ? `Merge ${result.mergedCount} fill${result.mergedCount === 1 ? '' : 's'}`
                          : 'Nothing new to import'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* -------------------------- MANUAL ENTRY -------------------------- */}
      {tab === 'manual' && (
        <div className="space-y-5">
          {manualError && (
            <div className="flex items-start gap-2.5 rounded-[10px] border border-lossBorder bg-lossSoft px-3.5 py-3 text-[12px] leading-relaxed text-lossInk">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{manualError}</span>
            </div>
          )}

          <section>
            <div className="eyebrow mb-2.5 !text-[9.5px]">Instrument &amp; timing</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="field-label">Symbol *</span>
                <input
                  className="field num uppercase"
                  placeholder="EURUSD"
                  value={manual.symbol}
                  onChange={(e) => setManualField('symbol', e.target.value.toUpperCase())}
                />
              </label>
              <div>
                <span className="field-label">Direction *</span>
                <Segmented
                  options={[
                    { value: 'BUY', label: 'Long · Buy' },
                    { value: 'SELL', label: 'Short · Sell' },
                  ]}
                  value={manual.side}
                  onChange={(v) => setManualField('side', v)}
                  ariaLabel="Direction"
                  className="w-full [&>button]:flex-1"
                />
              </div>
              <label className="block">
                <span className="field-label">Lots *</span>
                <input className="field num" type="number" min="0.01" step="0.01" value={manual.lots} onChange={(e) => setManualField('lots', e.target.value)} />
              </label>
              <div className="hidden lg:block" />
              <label className="block">
                <span className="field-label">Open time * <span className="text-faint">({timezone})</span></span>
                <input className="field num !text-[12px]" type="datetime-local" value={manual.open} onChange={(e) => setManualField('open', e.target.value)} />
              </label>
              <label className="block">
                <span className="field-label">Close time * <span className="text-faint">({timezone})</span></span>
                <input className="field num !text-[12px]" type="datetime-local" value={manual.close} onChange={(e) => setManualField('close', e.target.value)} />
              </label>
            </div>
          </section>

          <section>
            <div className="eyebrow mb-2.5 !text-[9.5px]">Prices &amp; result</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="field-label">Entry price *</span>
                <input className="field num" inputMode="decimal" placeholder="1.08420" value={manual.entry} onChange={(e) => setManualField('entry', e.target.value)} />
              </label>
              <label className="block">
                <span className="field-label">Initial stop loss</span>
                <input className="field num" inputMode="decimal" placeholder="1.08120" value={manual.sl} onChange={(e) => setManualField('sl', e.target.value)} />
              </label>
              <label className="block">
                <span className="field-label">Take profit</span>
                <input className="field num" inputMode="decimal" placeholder="1.09020" value={manual.tp} onChange={(e) => setManualField('tp', e.target.value)} />
              </label>
              <label className="block">
                <span className="field-label">Exit price *</span>
                <input className="field num" inputMode="decimal" placeholder="1.09020" value={manual.exit} onChange={(e) => setManualField('exit', e.target.value)} />
              </label>
              <label className="block">
                <span className="field-label">Commission <span className="text-faint">(− cost)</span></span>
                <input className="field num" inputMode="decimal" value={manual.commission} onChange={(e) => setManualField('commission', e.target.value)} />
              </label>
              <label className="block">
                <span className="field-label">Swap <span className="text-faint">(− cost)</span></span>
                <input className="field num" inputMode="decimal" value={manual.swap} onChange={(e) => setManualField('swap', e.target.value)} />
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">
                  Net P&amp;L * <span className="text-faint">({manualAccount?.currency ?? 'USD'})</span>
                  <button
                    type="button"
                    className="ml-auto text-[11px] font-semibold text-copperInk underline-offset-2 hover:underline"
                    onClick={estimatePnl}
                    title="Estimate from entry, exit, lots and costs"
                  >
                    Estimate from prices
                  </button>
                </span>
                <input className="field num" inputMode="decimal" placeholder="296.50" value={manual.pnl} onChange={(e) => setManualField('pnl', e.target.value)} />
              </label>
            </div>
            {estimateNote && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-tealBorder bg-teal-soft px-3 py-2 text-[11px] leading-relaxed text-tealInk">
                <Info size={13} className="mt-0.5 shrink-0" />
                {estimateNote}
              </div>
            )}
          </section>

          <section>
            <div className="eyebrow mb-2.5 !text-[9.5px]">Tags</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Setup tag <span className="text-faint">optional</span></span>
                <input className="field" placeholder="e.g. london_sweep" value={manual.setup} onChange={(e) => setManualField('setup', e.target.value)} />
                <span className="mt-1 block text-[10.5px] text-faint">A playbook card is created automatically if this setup is new.</span>
              </label>
              <label className="block">
                <span className="field-label">Mistake tag <span className="text-faint">optional</span></span>
                <input className="field" placeholder="e.g. fomo (leave blank for none)" value={manual.mistake} onChange={(e) => setManualField('mistake', e.target.value)} />
                <span className="mt-1 block text-[10.5px] text-faint">Mistake tags feed the Mistake Cost Report.</span>
              </label>
            </div>
          </section>

          <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between">
            <span>
              A unique trade ID is created for you. The original form values are kept as the raw row for audit.
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setManual(emptyManual(timezone)); setManualError(''); setEstimateNote(''); }}>
                Clear form
              </button>
              <button type="button" className="btn btn-primary btn-sm sm:btn" onClick={saveManual}>
                <PlusCircle size={15} />
                Add trade
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --------------------------- HISTORY --------------------------- */}
      {tab === 'history' && (
        <div>
          {imports.length > 0 && (
            <div className="mb-3 flex items-start gap-2 rounded-[10px] border border-line bg-panel2/50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">
              <Info size={14} className="mt-0.5 shrink-0 text-tealInk" />
              Undo removes the trades that import added and restores any existing trades whose partial fills it merged. Manual entries are not listed here.
            </div>
          )}
          <ImportHistory imports={imports} accounts={accounts} timezone={timezone} onUndo={onUndoImport} />
        </div>
      )}
    </Modal>
  );
}
