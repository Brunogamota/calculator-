import * as XLSX from 'xlsx';
import type { ReconciliationResult, DivergenceTransaction, MatchedTransaction } from '../types';
import { formatBRLPlain, isoToDisplay } from './formatters';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function divergenceLabel(d: DivergenceTransaction): string {
  switch (d.divergenceType) {
    case 'value_diff': return 'Valor diferente';
    case 'only_acquirer': return 'Só na adquirente';
    case 'only_bank': return 'Só no banco';
  }
}

function buildDivergenceRows(divergences: DivergenceTransaction[]) {
  return divergences.map((d) => ({
    'Data': d.acquirer?.displayDate ?? d.bank?.displayDate ?? '-',
    'Descrição / NSU': d.acquirer?.description ?? d.bank?.description ?? d.acquirer?.id ?? d.bank?.id ?? '-',
    'Valor Adquirente': d.acquirer ? formatBRLPlain(d.acquirer.amount) : '-',
    'Valor Banco': d.bank ? formatBRLPlain(d.bank.amount) : '-',
    'Diferença': d.valueDiff !== undefined ? formatBRLPlain(d.valueDiff) : '-',
    'Status': divergenceLabel(d),
  }));
}

function buildMatchedRows(matched: MatchedTransaction[]) {
  return matched.map((m) => ({
    'Data': m.acquirer.displayDate,
    'Descrição / NSU': m.acquirer.description ?? m.acquirer.id ?? '-',
    'Valor Adquirente': formatBRLPlain(m.acquirer.amount),
    'Valor Banco': formatBRLPlain(m.bank.amount),
    'Tipo de match': m.matchType === 'exact_id' ? 'ID exato'
      : m.matchType === 'exact_value_date' ? 'Valor + data'
      : m.matchType === 'value_d1' ? 'Valor + D+1'
      : m.matchType === 'value_window' ? 'Janela 3 dias'
      : 'Possível duplicata',
  }));
}

function buildSummaryRows(result: ReconciliationResult) {
  const totalDiv = result.divergences.length;
  const valueDiff = result.divergences.filter((d) => d.divergenceType === 'value_diff').length;
  const onlyAcq  = result.divergences.filter((d) => d.divergenceType === 'only_acquirer').length;
  const onlyBank = result.divergences.filter((d) => d.divergenceType === 'only_bank').length;
  return [
    { 'Métrica': 'Transações conciliadas', 'Quantidade': result.matched.length },
    { 'Métrica': 'Divergências encontradas', 'Quantidade': totalDiv },
    { 'Métrica': 'Valor diferente', 'Quantidade': valueDiff },
    { 'Métrica': 'Só na adquirente', 'Quantidade': onlyAcq },
    { 'Métrica': 'Só no banco', 'Quantidade': onlyBank },
    { 'Métrica': 'Valor total em divergência (R$)', 'Quantidade': formatBRLPlain(result.totalDivergenceValue) },
  ];
}

export function exportDivergences(result: ReconciliationResult) {
  const ws = XLSX.utils.json_to_sheet(buildDivergenceRows(result.divergences));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Divergências');
  XLSX.writeFile(wb, `conciliacao_${todayStr()}_divergencias.xlsx`);
}

export function exportFullReport(result: ReconciliationResult) {
  const wb = XLSX.utils.book_new();

  const wsResumo = XLSX.utils.json_to_sheet(buildSummaryRows(result));
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo');

  const wsDiverg = XLSX.utils.json_to_sheet(buildDivergenceRows(result.divergences));
  XLSX.utils.book_append_sheet(wb, wsDiverg, 'Divergências');

  const wsConcil = XLSX.utils.json_to_sheet(buildMatchedRows(result.matched));
  XLSX.utils.book_append_sheet(wb, wsConcil, 'Conciliadas');

  XLSX.writeFile(wb, `conciliacao_${todayStr()}_relatorio_completo.xlsx`);
}
