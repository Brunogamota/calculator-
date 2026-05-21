/// <reference lib="webworker" />

import type { WorkerInput, WorkerMessage, ParsedTransaction, MatchedTransaction, DivergenceTransaction } from '../types';
import { parseDate, parseAmount, addDaysToIso, toCents } from '../utils/formatters';

function parseRows(
  rows: Record<string, string>[],
  mapping: WorkerInput['acquirerMapping']
): ParsedTransaction[] {
  const out: ParsedTransaction[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rawDate  = row[mapping.date]   ?? '';
    const rawAmt   = row[mapping.amount] ?? '';
    const parsed   = parseDate(rawDate);
    if (!parsed) continue;
    const amount = parseAmount(rawAmt);
    out.push({
      idx: i,
      dateStr: parsed.iso,
      displayDate: parsed.display,
      amount,
      id: mapping.id ? row[mapping.id]?.trim() || undefined : undefined,
      description: mapping.description ? row[mapping.description]?.trim() || undefined : undefined,
    });
  }
  return out;
}

// Map key: `${dateStr}|${cents}` — uses integer cents to avoid float collisions
function makeKey(dateStr: string, amount: number): string {
  return `${dateStr}|${toCents(amount)}`;
}

const TOLERANCE_CENTS = 1; // R$ 0,01

self.onmessage = (e: MessageEvent<WorkerInput>) => {
  const send = (msg: WorkerMessage) => (self as DedicatedWorkerGlobalScope).postMessage(msg);

  const { acquirerRows, bankRows, acquirerMapping, bankMapping } = e.data;

  send({ type: 'progress', percent: 8, label: 'Lendo arquivos...' });

  const acquirer = parseRows(acquirerRows, acquirerMapping);
  const bank     = parseRows(bankRows, bankMapping);

  send({ type: 'progress', percent: 30, label: 'Normalizando datas e valores...' });

  // Build lookup structures for bank transactions
  const bankByKey  = new Map<string, ParsedTransaction[]>(); // exact key
  const bankById   = new Map<string, ParsedTransaction>();   // by ID
  const bankUsed   = new Set<number>();

  for (const t of bank) {
    const key = makeKey(t.dateStr, t.amount);
    if (!bankByKey.has(key)) bankByKey.set(key, []);
    bankByKey.get(key)!.push(t);
    if (t.id) bankById.set(t.id, t);
  }

  send({ type: 'progress', percent: 50, label: 'Cruzando transações...' });

  const matched: MatchedTransaction[] = [];
  const divergences: DivergenceTransaction[] = [];

  // Find bank tx by date offset + amount (with ±1 cent tolerance on neighbouring keys)
  function findByDateAmt(
    acq: ParsedTransaction,
    dateStr: string
  ): ParsedTransaction | null {
    // Check the exact cent key and ±1 cent neighbours
    for (let delta = 0; delta <= TOLERANCE_CENTS; delta++) {
      for (const sign of [1, -1]) {
        if (delta === 0 && sign === -1) continue;
        const targetCents = toCents(acq.amount) + sign * delta;
        const key = `${dateStr}|${targetCents}`;
        const candidates = bankByKey.get(key);
        if (!candidates) continue;
        for (const b of candidates) {
          if (!bankUsed.has(b.idx)) return b;
        }
      }
    }
    return null;
  }

  const chunkSize = 500;
  for (let i = 0; i < acquirer.length; i++) {
    if (i > 0 && i % chunkSize === 0) {
      const pct = 50 + Math.round((i / acquirer.length) * 35);
      send({ type: 'progress', percent: pct, label: 'Cruzando transações...' });
    }

    const acq = acquirer[i];
    let bankMatch: ParsedTransaction | null = null;
    let matchType: MatchedTransaction['matchType'] = 'exact_value_date';

    // Priority 1: match by NSU/ID
    if (acq.id && bankById.has(acq.id)) {
      const b = bankById.get(acq.id)!;
      if (!bankUsed.has(b.idx)) {
        if (Math.abs(toCents(b.amount) - toCents(acq.amount)) <= TOLERANCE_CENTS) {
          bankMatch = b;
          matchType = 'exact_id';
        } else {
          // Same ID, values differ — divergence (do not try further matching)
          bankUsed.add(b.idx);
          divergences.push({
            kind: 'divergence',
            divergenceType: 'value_diff',
            acquirer: acq,
            bank: b,
            valueDiff: acq.amount - b.amount,
          });
          continue;
        }
      }
    }

    // Priority 2: exact value + exact date
    if (!bankMatch) {
      const b = findByDateAmt(acq, acq.dateStr);
      if (b) { bankMatch = b; matchType = 'exact_value_date'; }
    }

    // Priority 3: value + ±1 day (D+1 banking compensation)
    if (!bankMatch) {
      for (const d of [-1, 1]) {
        const b = findByDateAmt(acq, addDaysToIso(acq.dateStr, d));
        if (b) { bankMatch = b; matchType = 'value_d1'; break; }
      }
    }

    // Priority 4: value + ±2/3 day window (anticipations, slow compensations)
    if (!bankMatch) {
      for (const d of [-3, -2, 2, 3]) {
        const b = findByDateAmt(acq, addDaysToIso(acq.dateStr, d));
        if (b) { bankMatch = b; matchType = 'value_window'; break; }
      }
    }

    if (bankMatch) {
      bankUsed.add(bankMatch.idx);
      matched.push({ kind: 'matched', matchType, acquirer: acq, bank: bankMatch });
    } else {
      divergences.push({ kind: 'divergence', divergenceType: 'only_acquirer', acquirer: acq });
    }
  }

  send({ type: 'progress', percent: 88, label: 'Identificando divergências...' });

  // Remaining bank transactions with no acquirer counterpart
  for (const b of bank) {
    if (!bankUsed.has(b.idx)) {
      divergences.push({ kind: 'divergence', divergenceType: 'only_bank', bank: b });
    }
  }

  // Total value in divergence (sum of absolute values)
  let totalDivergenceValue = 0;
  for (const d of divergences) {
    if (d.divergenceType === 'value_diff' && d.valueDiff !== undefined) {
      totalDivergenceValue += Math.abs(d.valueDiff);
    } else if (d.divergenceType === 'only_acquirer' && d.acquirer) {
      totalDivergenceValue += Math.abs(d.acquirer.amount);
    } else if (d.divergenceType === 'only_bank' && d.bank) {
      totalDivergenceValue += Math.abs(d.bank.amount);
    }
  }

  send({ type: 'progress', percent: 98, label: 'Finalizando...' });
  send({ type: 'result', data: { matched, divergences, totalDivergenceValue } });
};
