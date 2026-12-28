import type { DerivedTrade, Side, Trade, TradeNotes } from '../types';
import {
  cleanSymbol,
  formatDateTime,
  hashString,
  hasMistakeTag,
  normalizeTag,
  pad2,
  parseBrokerTime,
  parseNumber,
  round,
  todayKey,
} from './format';

/* ------------------------------------------------------------------ */
/* Schema                                                              */
/* ------------------------------------------------------------------ */

export type MappableField =
  | 'trade_id'
  | 'position_id'
  | 'symbol'
  | 'side'
  | 'lots'
  | 'open_time'
  | 'close_time'
  | 'entry_price'
  | 'initial_sl'
  | 'take_profit'
  | 'exit_price'
  | 'commission'
  | 'swap'
  | 'pnl_net'
  | 'setup_tag'
  | 'mistake_tag'
  | 'mae'
  | 'mfe';

export interface FieldDef {
  key: MappableField;
  label: string;
  required: boolean;
  hint: string;
  aliases: string[];
}

export const FIELD_DEFS: FieldDef[] = [
  {
    key: 'trade_id',
    label: 'Trade ID',
    required: false,
    hint: 'Unique ticket. Duplicate IDs in the same account are skipped.',
    aliases: ['trade_id', 'tradeid', 'id', 'trade', 'ticket', 'ticket_id', 'ticket_no', 'order_id', 'order', 'deal_id', 'deal', 'position_ticket'],
  },
  {
    key: 'position_id',
    label: 'Position ID',
    required: false,
    hint: 'Rows with the same position ID are merged as partial fills.',
    aliases: ['position_id', 'positionid', 'position', 'pos_id', 'position_ref', 'position_number', 'group_id'],
  },
  {
    key: 'symbol',
    label: 'Symbol',
    required: true,
    hint: 'Instrument, e.g. EURUSD or EURUSD.pro.',
    aliases: ['symbol', 'pair', 'instrument', 'ticker', 'asset', 'currency_pair', 'market'],
  },
  { key: 'side', label: 'Side', required: true, hint: 'Buy/Long or Sell/Short.', aliases: ['side', 'type', 'direction', 'action', 'order_type', 'buy_sell', 'buysell'] },
  { key: 'lots', label: 'Lots / Volume', required: true, hint: 'Position size in lots.', aliases: ['lots', 'lot', 'volume', 'size', 'qty', 'quantity', 'lot_size', 'lotsize', 'contracts'] },
  {
    key: 'open_time',
    label: 'Open time',
    required: true,
    hint: 'Broker server time. No offset is read as UTC.',
    aliases: ['open_time', 'opentime', 'open', 'open_date', 'open_date_time', 'entry_time', 'entry_date', 'time_open', 'date_open', 'trade_open_time', 'datetime', 'date'],
  },
  {
    key: 'close_time',
    label: 'Close time',
    required: true,
    hint: 'Broker server time. No offset is read as UTC.',
    aliases: ['close_time', 'closetime', 'close', 'close_date', 'close_date_time', 'exit_time', 'exit_date', 'time_close', 'date_close', 'trade_close_time'],
  },
  {
    key: 'entry_price',
    label: 'Entry price',
    required: true,
    hint: 'Fill price when the position opened.',
    aliases: ['entry_price', 'entryprice', 'open_price', 'openprice', 'price_open', 'entry', 'price', 'avg_entry', 'average_entry'],
  },
  {
    key: 'initial_sl',
    label: 'Initial stop loss',
    required: false,
    hint: 'Original stop. Needed for R-multiples and risk estimates.',
    aliases: ['initial_sl', 'sl', 'stop_loss', 'stoploss', 'stop', 'sl_price', 'stop_price', 'stop_loss_price', 'initial_stop', 'initial_stop_loss', 's_l'],
  },
  {
    key: 'take_profit',
    label: 'Take profit',
    required: false,
    hint: 'Target price. Used for planned R.',
    aliases: ['take_profit', 'takeprofit', 'tp', 'tp_price', 'target', 'profit_target', 'take_profit_price', 't_p'],
  },
  {
    key: 'exit_price',
    label: 'Exit price',
    required: true,
    hint: 'Fill price when the position closed.',
    aliases: ['exit_price', 'exitprice', 'close_price', 'closeprice', 'price_close', 'exit', 'closing_price', 'avg_exit'],
  },
  { key: 'commission', label: 'Commission', required: false, hint: 'Negative numbers are costs.', aliases: ['commission', 'commissions', 'comm', 'fee', 'fees', 'commission_usd', 'charge'] },
  { key: 'swap', label: 'Swap', required: false, hint: 'Rollover / financing cost.', aliases: ['swap', 'swaps', 'rollover', 'rollover_fee', 'financing', 'interest'] },
  {
    key: 'pnl_net',
    label: 'Net P&L',
    required: true,
    hint: 'Broker net result after commission and swap. Used as the source of truth.',
    aliases: ['pnl_net', 'pnl', 'net_pnl', 'net_profit', 'profit', 'profit_loss', 'net', 'netpl', 'pnl_usd', 'realized_pnl', 'close_pnl', 'profit_usd', 'result', 'p_l', 'p_l_usd', 'net_p_l'],
  },
  {
    key: 'setup_tag',
    label: 'Setup tag',
    required: false,
    hint: 'Playbook setup, e.g. london_sweep.',
    aliases: ['setup_tag', 'setup', 'strategy', 'playbook', 'setup_name', 'trade_setup', 'setup_tag_name'],
  },
  {
    key: 'mistake_tag',
    label: 'Mistake tag',
    required: false,
    hint: 'Execution error, e.g. fomo. “none” is treated as empty.',
    aliases: ['mistake_tag', 'mistake', 'mistakes', 'error_tag', 'error', 'behavioral_tag', 'mistake_tag_name'],
  },
  {
    key: 'mae',
    label: 'MAE',
    required: false,
    hint: 'Max adverse excursion (heat) in account currency, entered as a positive amount.',
    aliases: ['mae', 'max_adverse_excursion', 'max_adverse', 'adverse_excursion', 'mae_usd', 'max_adverse_excursion_usd', 'mae_cash'],
  },
  {
    key: 'mfe',
    label: 'MFE',
    required: false,
    hint: 'Max favorable excursion (peak open profit) in account currency.',
    aliases: ['mfe', 'max_favorable_excursion', 'max_favorable', 'favorable_excursion', 'mfe_usd', 'max_favorable_excursion_usd', 'mfe_cash'],
  },
];

export const REQUIRED_FIELDS: MappableField[] = FIELD_DEFS.filter((f) => f.required).map((f) => f.key);

export type Mapping = Record<MappableField, string>;

export function emptyMapping(): Mapping {
  return FIELD_DEFS.reduce((acc, f) => {
    acc[f.key] = '';
    return acc;
  }, {} as Mapping);
}

export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toLowerCase()
    .replace(/&/g, '_and_')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/* ------------------------------------------------------------------ */
/* Delimited text parser                                               */
/* ------------------------------------------------------------------ */

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
  delimiter: string;
}

function countDelimiters(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) count++;
  }
  return count;
}

/** Parse CSV, TSV or semicolon-delimited exports. Handles quoted cells and embedded newlines. */
export function parseDelimitedCsv(input: string): ParsedCsv {
  const text = String(input ?? '').replace(/^\uFEFF/, '');
  if (!text.trim()) throw new Error('The CSV is empty. Paste some rows or choose a file.');

  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const candidates = [',', ';', '\t'];
  let delimiter = ',';
  let best = -1;
  for (const d of candidates) {
    const c = countDelimiters(firstLine, d);
    if (c > best) {
      best = c;
      delimiter = d;
    }
  }

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.trim() === '') {
      inQuotes = true;
      cell = '';
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      cell = '';
      if (row.some((c) => c.trim() !== '')) matrix.push(row);
      row = [];
    } else if (ch === '\r') {
      // ignore; \r\n is handled by the \n branch
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.trim() !== '')) matrix.push(row);
  if (inQuotes) throw new Error('A quoted cell is not closed. Check the CSV for a missing quote mark.');
  if (matrix.length === 0) throw new Error('No rows found in the CSV.');
  if (matrix.length === 1 && matrix[0].length === 1) {
    throw new Error('Only one column was detected. Use a comma, semicolon or tab separated export.');
  }

  const rawHeaders = matrix[0].map((h, i) => h.replace(/^\uFEFF/, '').trim() || `column_${i + 1}`);
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const values = matrix[r];
    if (!values.some((v) => v.trim() !== '')) continue;
    const record: Record<string, string> = {};
    headers.forEach((h, i) => {
      record[h] = values[i] ?? '';
    });
    rows.push(record);
  }
  if (!rows.length) throw new Error('No data rows found below the header row.');
  return { headers, rows, delimiter };
}

/* ------------------------------------------------------------------ */
/* Schema detection                                                    */
/* ------------------------------------------------------------------ */

export function detectMapping(headers: string[]): Mapping {
  const mapping = emptyMapping();
  const normalized = headers.map((h) => ({ header: h, norm: normalizeHeader(h) }));
  const used = new Set<string>();

  // Exact alias matches first.
  for (const field of FIELD_DEFS) {
    const aliases = field.aliases.map(normalizeHeader);
    for (const alias of aliases) {
      const found = normalized.find((h) => !used.has(h.header) && h.norm === alias);
      if (found) {
        mapping[field.key] = found.header;
        used.add(found.header);
        break;
      }
    }
  }

  // Safe partial matches for verbose broker headers (e.g. "Net P&L (USD)").
  for (const field of FIELD_DEFS) {
    if (mapping[field.key]) continue;
    const candidates = field.aliases.map(normalizeHeader).filter((a) => a.length >= 4);
    const found = normalized.find((h) => {
      if (used.has(h.header)) return false;
      if (h.norm.length < 4) return false;
      return candidates.some((a) => h.norm === a || h.norm.startsWith(`${a}_`) || h.norm.endsWith(`_${a}`));
    });
    if (found) {
      mapping[field.key] = found.header;
      used.add(found.header);
    }
  }

  return mapping;
}

export function missingRequiredFields(mapping: Mapping): MappableField[] {
  return REQUIRED_FIELDS.filter((k) => !mapping[k]);
}

export function parseSide(raw: string | null | undefined): Side | null {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  if (s === '0' || s === 'buy' || s === 'long' || s === 'b' || s === 'bid' || s.startsWith('buy')) return 'BUY';
  if (s === '1' || s === 'sell' || s === 'short' || s === 's' || s === 'ask' || s.startsWith('sell')) return 'SELL';
  if (s.includes('long')) return 'BUY';
  if (s.includes('short')) return 'SELL';
  return null;
}

/* ------------------------------------------------------------------ */
/* Row -> Trade                                                        */
/* ------------------------------------------------------------------ */

export interface RowError {
  row: number;
  message: string;
}

interface DraftResult {
  trade?: Trade;
  error?: string;
}

interface DraftOptions {
  accountId: string;
  source: 'csv' | 'manual' | 'sample';
  importId?: string;
  now: string;
  mappedRow: Record<string, string>;
}

function rawValue(row: Record<string, string>, mapping: Mapping, key: MappableField): string {
  const header = mapping[key];
  return header ? (row[header] ?? '').trim() : '';
}

function emptyNotes(): TradeNotes {
  return { why: '', felt: '', differently: '' };
}

/** Convert one CSV row into a fresh Trade (before validation of duplicates). */
export function draftTradeFromRow(row: Record<string, string>, mapping: Mapping, opts: DraftOptions): DraftResult {
  const line = (key: MappableField) => rawValue(row, mapping, key);
  const rawSymbol = line('symbol');
  const symbol = cleanSymbol(rawSymbol);
  if (!symbol) return { error: 'Missing symbol.' };

  const side = parseSide(line('side'));
  if (!side) return { error: `Side “${line('side') || '—'}” is not Buy or Sell.` };

  const lots = parseNumber(line('lots'));
  if (lots === null || lots <= 0) return { error: 'Lots / volume must be a number above zero.' };

  const openDate = parseBrokerTime(line('open_time'));
  if (!openDate) return { error: 'Open time is missing or not a valid date.' };
  const closeDate = parseBrokerTime(line('close_time'));
  if (!closeDate) return { error: 'Close time is missing or not a valid date.' };
  if (closeDate.getTime() < openDate.getTime()) return { error: 'Close time is before open time.' };

  const entryPrice = parseNumber(line('entry_price'));
  if (entryPrice === null || entryPrice <= 0) return { error: 'Entry price must be a number above zero.' };
  const exitPrice = parseNumber(line('exit_price'));
  if (exitPrice === null || exitPrice <= 0) return { error: 'Exit price must be a number above zero.' };

  const pnlNet = parseNumber(line('pnl_net'));
  if (pnlNet === null) return { error: 'Net P&L is missing or not a number.' };

  const slRaw = parseNumber(line('initial_sl'));
  const initialSl = slRaw !== null && slRaw > 0 ? slRaw : null;
  const tpRaw = parseNumber(line('take_profit'));
  const takeProfit = tpRaw !== null && tpRaw > 0 ? tpRaw : null;

  const commission = parseNumber(line('commission')) ?? 0;
  const swap = parseNumber(line('swap')) ?? 0;
  const maeRaw = parseNumber(line('mae'));
  const mfeRaw = parseNumber(line('mfe'));
  const mae = maeRaw !== null ? Math.abs(maeRaw) : null;
  const mfe = mfeRaw !== null ? Math.abs(mfeRaw) : null;

  let id = line('trade_id');
  if (!id) {
    const fingerprint = [
      symbol,
      side,
      lots,
      openDate.toISOString(),
      closeDate.toISOString(),
      entryPrice,
      exitPrice,
      pnlNet,
      commission,
    ].join('|');
    id = `AUTO-${hashString(fingerprint)}`;
  }

  const positionIdRaw = line('position_id');
  const positionId = positionIdRaw ? positionIdRaw : undefined;
  const setupTag = normalizeTag(line('setup_tag'));
  const mistakeTag = normalizeTag(line('mistake_tag'));

  const rawRow: Record<string, string> = { ...row };

  const trade: Trade = {
    id,
    accountId: opts.accountId,
    symbol,
    rawSymbol,
    side,
    lots,
    openTime: openDate.toISOString(),
    closeTime: closeDate.toISOString(),
    entryPrice,
    exitPrice,
    initialSl,
    takeProfit,
    commission: round(commission, 4),
    swap: round(swap, 4),
    pnlNet: round(pnlNet, 4),
    setupTag,
    mistakeTag,
    mae,
    mfe,
    positionId,
    raw: rawRow,
    rawRows: [rawRow],
    source: opts.source,
    importId: opts.importId,
    notes: emptyNotes(),
    mood: null,
    rules: {},
    screenshots: [],
    createdAt: opts.now,
    updatedAt: opts.now,
  };
  return { trade };
}

/* ------------------------------------------------------------------ */
/* Partial fill merge                                                  */
/* ------------------------------------------------------------------ */

function mergeFill(target: Trade, fill: Trade, rawRow: Record<string, string>, now: string): Trade {
  const oldLots = target.lots;
  const newLots = fill.lots;
  const totalLots = oldLots + newLots;
  const weighted = (a: number, b: number) => (totalLots > 0 ? (a * oldLots + b * newLots) / totalLots : a);
  const open = Math.min(new Date(target.openTime).getTime(), new Date(fill.openTime).getTime());
  const close = Math.max(new Date(target.closeTime).getTime(), new Date(fill.closeTime).getTime());
  const setupTag = target.setupTag || fill.setupTag;
  const mistakeTag = target.mistakeTag || fill.mistakeTag;
  const mae = target.mae !== null || fill.mae !== null ? Math.max(target.mae ?? 0, fill.mae ?? 0) : null;
  const mfe = target.mfe !== null || fill.mfe !== null ? Math.max(target.mfe ?? 0, fill.mfe ?? 0) : null;
  return {
    ...target,
    lots: round(totalLots, 4),
    openTime: new Date(open).toISOString(),
    closeTime: new Date(close).toISOString(),
    entryPrice: Number(weighted(target.entryPrice, fill.entryPrice).toFixed(8)),
    exitPrice: Number(weighted(target.exitPrice, fill.exitPrice).toFixed(8)),
    initialSl: target.initialSl ?? fill.initialSl,
    takeProfit: target.takeProfit ?? fill.takeProfit,
    commission: round(target.commission + fill.commission, 4),
    swap: round(target.swap + fill.swap, 4),
    pnlNet: round(target.pnlNet + fill.pnlNet, 4),
    mae,
    mfe,
    setupTag,
    mistakeTag,
    rawRows: [...target.rawRows, rawRow],
    importId: target.importId ?? fill.importId,
    updatedAt: now,
  };
}

/* ------------------------------------------------------------------ */
/* Import reconstruction                                               */
/* ------------------------------------------------------------------ */

export interface ImportOptions {
  accountId: string;
  existingTrades: Trade[];
  source?: 'csv' | 'paste';
  importId?: string;
  now?: string;
}

export interface ImportResult {
  added: Trade[];
  updated: Trade[];
  updatedBefore: Trade[];
  addedCount: number;
  mergedCount: number;
  duplicateCount: number;
  skippedCount: number;
  parsedCount: number;
  rowCount: number;
  errors: RowError[];
}

/**
 * Rebuild trades from mapped rows against the target account:
 *  1. Skip duplicate trade IDs already in the account or earlier in the file.
 *  2. Merge rows that share a non-empty position ID (partial fills).
 *  3. Add remaining rows as new trades.
 */
export function reconstructImport(rows: Record<string, string>[], mapping: Mapping, opts: ImportOptions): ImportResult {
  const now = opts.now ?? new Date().toISOString();
  const source = opts.source ?? 'csv';
  const accountId = opts.accountId;

  const persisted = new Map<string, Trade>();
  const positionIndex = new Map<string, { from: 'existing' | 'added'; id: string }>();
  const seenIds = new Set<string>();
  for (const t of opts.existingTrades) {
    if (t.accountId !== accountId) continue;
    persisted.set(t.id, t);
    seenIds.add(t.id);
    if (t.positionId) positionIndex.set(t.positionId, { from: 'existing', id: t.id });
  }

  const added = new Map<string, Trade>();
  const before = new Map<string, Trade>();
  const errors: RowError[] = [];
  let duplicateCount = 0;
  let mergedCount = 0;
  let skippedCount = 0;
  let parsedCount = 0;

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // header is row 1
    const result = draftTradeFromRow(row, mapping, { accountId, source: 'csv', importId: opts.importId, now, mappedRow: row });
    if (!result.trade) {
      skippedCount++;
      errors.push({ row: rowNumber, message: result.error ?? 'Row could not be read.' });
      return;
    }
    const incoming = result.trade;
    parsedCount++;

    if (seenIds.has(incoming.id)) {
      duplicateCount++;
      return;
    }

    let merged = false;
    if (incoming.positionId) {
      const hit = positionIndex.get(incoming.positionId);
      if (hit) {
        if (hit.from === 'existing') {
          const current = persisted.get(hit.id);
          if (current) {
            if (!before.has(current.id)) before.set(current.id, current);
            persisted.set(current.id, mergeFill(current, incoming, row, now));
            merged = true;
          }
        } else {
          const current = added.get(hit.id);
          if (current) {
            added.set(hit.id, mergeFill(current, incoming, row, now));
            merged = true;
          }
        }
      }
    }

    seenIds.add(incoming.id);
    if (merged) {
      mergedCount++;
      return;
    }

    added.set(incoming.id, incoming);
    if (incoming.positionId) positionIndex.set(incoming.positionId, { from: 'added', id: incoming.id });
  });

  const updated = Array.from(persisted.values());
  return {
    added: Array.from(added.values()),
    updated,
    updatedBefore: Array.from(before.values()),
    addedCount: added.size,
    mergedCount,
    duplicateCount,
    skippedCount,
    parsedCount,
    rowCount: rows.length,
    errors,
  };
}

/** Small helper for the preview table. */
export function previewMappedRows(rows: Record<string, string>[], mapping: Mapping, limit = 4): { row: number; values: Partial<Record<MappableField, string>> }[] {
  return rows.slice(0, limit).map((r, i) => {
    const values: Partial<Record<MappableField, string>> = {};
    for (const f of FIELD_DEFS) {
      if (mapping[f.key]) values[f.key] = (r[mapping[f.key]] ?? '').trim();
    }
    return { row: i + 2, values };
  });
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

export interface ExportRow {
  [key: string]: string | number | boolean | null;
}

export function buildExportRows(trades: DerivedTrade[], timezone: string): ExportRow[] {
  return trades.map((t) => {
    const rulesEntries = Object.entries(t.rules ?? {});
    return {
      trade_id: t.id,
      account_id: t.accountId,
      account_name: t.accountName,
      symbol: t.symbol,
      raw_symbol: t.rawSymbol,
      side: t.side,
      lots: t.lots,
      open_time_utc: t.openTime,
      close_time_utc: t.closeTime,
      open_time_local: formatDateTime(t.openTime, timezone),
      close_time_local: formatDateTime(t.closeTime, timezone, { year: false }),
      entry_price: t.entryPrice,
      initial_sl: t.initialSl,
      take_profit: t.takeProfit,
      exit_price: t.exitPrice,
      commission: t.commission,
      swap: t.swap,
      gross_pnl: t.grossPnl,
      pnl_net: t.pnlNet,
      realized_r: t.realizedR,
      planned_r: t.plannedR,
      risk_amount: t.riskAmount,
      duration_minutes: round(t.durationMin, 2),
      session: t.session,
      close_day_local: t.dayKey,
      setup_tag: t.setupTag,
      mistake_tag: t.mistakeTag,
      mae: t.mae,
      mfe: t.mfe,
      mood: t.mood,
      notes_why: t.notes.why,
      notes_felt: t.notes.felt,
      notes_differently: t.notes.differently,
      rules_checked: rulesEntries.filter(([, v]) => v === true).length,
      rules_total: rulesEntries.length,
      screenshot_count: t.screenshots.length,
    };
  });
}

function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(rows: ExportRow[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(headers.map((h) => csvCell(row[h])).join(','));
  return lines.join('\r\n');
}

export function buildJsonExport(trades: DerivedTrade[], timezone: string): string {
  const payload = {
    exported_at: new Date().toISOString(),
    timezone,
    trade_count: trades.length,
    trades: trades.map((t) => ({
      ...buildExportRows([t], timezone)[0],
      raw_csv_row: t.raw,
      raw_rows: t.rawRows,
      notes: t.notes,
      rules: t.rules,
      screenshots: t.screenshots,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ------------------------------------------------------------------ */
/* Sample CSV for the import modal                                     */
/* ------------------------------------------------------------------ */

export function buildExampleCsv(): string {
  const d = (offset: number) => {
    const dt = new Date(Date.now() - offset * 86400000);
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  };
  const day1 = d(3);
  const day2 = d(2);
  const day3 = d(1);
  return [
    'trade_id,symbol,side,lots,open_time,close_time,entry_price,initial_sl,exit_price,commission,swap,pnl_net,setup_tag,mistake_tag',
    `MT5-884120,EURUSD.pro,BUY,0.50,${day1}T08:15:00Z,${day1}T10:42:00Z,1.08420,1.08120,1.09020,-3.50,0.00,296.50,london_sweep,none`,
    `MT5-884121,GBPUSD,SELL,0.40,${day1}T14:05:00Z,${day1}T15:20:00Z,1.27150,1.27420,1.27310,-2.80,0.00,-66.80,ny_reversal,early_exit`,
    `MT5-884122,XAUUSD,BUY,0.10,${day2}T09:30:00Z,${day2}T11:05:00Z,2648.40,2641.90,2662.10,-4.20,-1.10,243.30,london_sweep,none`,
    `MT5-884123,USDJPY,SELL,0.30,${day2}T17:45:00Z,${day2}T18:30:00Z,154.820,155.120,154.960,-2.10,0.00,-31.28,range_fade,fomo`,
    `MT5-884124,AUDUSD,BUY,0.60,${day3}T06:10:00Z,${day3}T09:25:00Z,0.65840,0.65590,0.66190,-3.00,0.80,206.20,asian_breakout,none`,
  ].join('\n');
}

export function rowHasMistake(tag: string): boolean {
  return hasMistakeTag(tag);
}

export function sampleToday(tz: string): string {
  return todayKey(tz);
}
