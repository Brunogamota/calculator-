import { useMemo, useRef, useState } from 'react';
import type { DivergenceTransaction, MatchedTransaction, ReconciliationResult } from '../types';
import { formatBRL, formatBRLPlain } from '../utils/formatters';
import { exportDivergences, exportFullReport } from '../utils/exporter';

type DivTab = 'all' | 'value_diff' | 'only_acquirer' | 'only_bank';
type SortDir = 'asc' | 'desc';

const ITEMS_PER_PAGE = 20;

export default function ResultScreen({ result }: { result: ReconciliationResult }) {
  const onlyAcq  = result.divergences.filter((d) => d.divergenceType === 'only_acquirer').length;
  const onlyBank = result.divergences.filter((d) => d.divergenceType === 'only_bank').length;
  const valueDiff = result.divergences.filter((d) => d.divergenceType === 'value_diff').length;

  return (
    <div className="fade-in space-y-8">
      {/* BLOCO 1 — Resumo executivo */}
      <SummaryBlock result={result} onlyAcq={onlyAcq} onlyBank={onlyBank} />

      {/* BLOCO 2 — Tabela de divergências */}
      <DivergenceBlock divergences={result.divergences} total={result.divergences.length} counts={{ onlyAcq, onlyBank, valueDiff }} />

      {/* BLOCO 3 — Conciliadas (colapsável) */}
      <MatchedBlock matched={result.matched} />

      {/* BLOCO 4 — Exportar */}
      <ExportBlock result={result} />
    </div>
  );
}

/* ============================================================ */
/* BLOCO 1 — Resumo executivo                                    */
/* ============================================================ */

function SummaryBlock({
  result,
  onlyAcq,
  onlyBank,
}: {
  result: ReconciliationResult;
  onlyAcq: number;
  onlyBank: number;
}) {
  const cards = [
    { label: 'Conciliadas',          value: result.matched.length,          color: '#22c55e' },
    { label: 'Divergências',         value: result.divergences.length,       color: '#f72662' },
    { label: 'Só na adquirente',     value: onlyAcq,                        color: '#f59e0b' },
    { label: 'Só no banco',          value: onlyBank,                       color: '#f59e0b' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="bg-surface border border-border p-5 flex flex-col gap-2"
            style={{ borderRadius: '2px' }}
          >
            <span className="text-[11px] tracking-[0.2em] font-semibold text-muted uppercase">
              {c.label}
            </span>
            <span
              className="font-black text-[32px] leading-none"
              style={{ color: c.color, fontWeight: 900 }}
            >
              {c.value.toLocaleString('pt-BR')}
            </span>
          </div>
        ))}
      </div>

      {/* Bloco de impacto com faixa diagonal */}
      {result.totalDivergenceValue > 0 && (
        <div className="relative overflow-hidden" style={{ borderRadius: '2px' }}>
          {/* Fundo base */}
          <div className="absolute inset-0 bg-[#1a0d13]" />
          {/* Faixa diagonal de assinatura */}
          <div
            aria-hidden
            className="absolute pointer-events-none"
            style={{
              inset: 0,
              background:
                'linear-gradient(115deg, #f72662 0%, rgba(247,38,98,0.7) 25%, rgba(247,38,98,0.2) 50%, transparent 75%)',
            }}
          />
          <div
            aria-hidden
            className="absolute pointer-events-none"
            style={{
              left: '-8%',
              right: '-8%',
              top: '35%',
              height: '100px',
              background:
                'linear-gradient(115deg, rgba(20,10,16,0.55) 0%, rgba(20,10,16,0.2) 40%, transparent 70%)',
              transform: 'rotate(-7deg)',
            }}
          />
          <div className="relative z-10 px-7 py-8 md:px-10">
            <div className="text-[11px] tracking-[0.28em] font-semibold text-white/75 mb-3">
              VALOR TOTAL EM DIVERGÊNCIA
            </div>
            <div
              className="font-black text-white leading-none mb-2"
              style={{ fontSize: 'clamp(36px, 6vw, 56px)', fontWeight: 900 }}
            >
              R$ {formatBRLPlain(result.totalDivergenceValue)}
            </div>
            <p className="text-white/75 text-sm">
              esse valor precisa de atenção antes do fechamento
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================ */
/* BLOCO 2 — Tabela de divergências                              */
/* ============================================================ */

function DivergenceBlock({
  divergences,
  total,
  counts,
}: {
  divergences: DivergenceTransaction[];
  total: number;
  counts: { onlyAcq: number; onlyBank: number; valueDiff: number };
}) {
  const [tab, setTab]     = useState<DivTab>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'date' | 'amount_acq' | 'amount_bank' | 'diff'>('date');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage]   = useState(0);

  const tabs: { id: DivTab; label: string; count: number }[] = [
    { id: 'all',           label: 'Todas',             count: total },
    { id: 'value_diff',    label: 'Valor diferente',   count: counts.valueDiff },
    { id: 'only_acquirer', label: 'Só na adquirente',  count: counts.onlyAcq },
    { id: 'only_bank',     label: 'Só no banco',       count: counts.onlyBank },
  ];

  const filtered = useMemo(() => {
    let items = tab === 'all' ? divergences : divergences.filter((d) => d.divergenceType === tab);

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter((d) => {
        const acq = d.acquirer;
        const bnk = d.bank;
        return (
          acq?.description?.toLowerCase().includes(q) ||
          acq?.id?.toLowerCase().includes(q) ||
          bnk?.description?.toLowerCase().includes(q) ||
          bnk?.id?.toLowerCase().includes(q) ||
          acq?.displayDate?.includes(q) ||
          bnk?.displayDate?.includes(q)
        );
      });
    }

    items = [...items].sort((a, b) => {
      let va: number | string = 0;
      let vb: number | string = 0;
      if (sortKey === 'date') {
        va = a.acquirer?.dateStr ?? a.bank?.dateStr ?? '';
        vb = b.acquirer?.dateStr ?? b.bank?.dateStr ?? '';
      } else if (sortKey === 'amount_acq') {
        va = a.acquirer?.amount ?? 0;
        vb = b.acquirer?.amount ?? 0;
      } else if (sortKey === 'amount_bank') {
        va = a.bank?.amount ?? 0;
        vb = b.bank?.amount ?? 0;
      } else {
        va = Math.abs(a.valueDiff ?? 0);
        vb = Math.abs(b.valueDiff ?? 0);
      }
      return sortDir === 'asc'
        ? va < vb ? -1 : va > vb ? 1 : 0
        : va > vb ? -1 : va < vb ? 1 : 0;
    });

    return items;
  }, [divergences, tab, search, sortKey, sortDir]);

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paged = filtered.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
    setPage(0);
  }

  function handleTabChange(t: DivTab) { setTab(t); setPage(0); }
  function handleSearch(s: string) { setSearch(s); setPage(0); }

  return (
    <div className="bg-surface border border-border" style={{ borderRadius: '2px' }}>
      <div className="px-5 md:px-6 pt-5 pb-4 border-b border-border">
        <div className="text-[11px] tracking-[0.28em] font-semibold text-accent mb-4">
          DIVERGÊNCIAS ENCONTRADAS
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 mb-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => handleTabChange(t.id)}
              className={[
                'text-xs font-semibold px-3 py-1.5 border transition-colors duration-150',
                tab === t.id
                  ? 'bg-accent border-accent text-white'
                  : 'border-border text-muted hover:border-[#46414f] hover:text-text',
              ].join(' ')}
              style={{ borderRadius: '2px' }}
            >
              {t.label}
              <span className="ml-1.5 opacity-70">{t.count}</span>
            </button>
          ))}
        </div>

        {/* Busca */}
        <input
          type="text"
          placeholder="Buscar por descrição, NSU ou data..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          className="w-full md:max-w-xs bg-[#15131a] border border-border px-3 py-2 text-sm text-text placeholder:text-[#4a4850] outline-none focus:border-accent transition-colors"
          style={{ borderRadius: '2px' }}
        />
      </div>

      {/* Tabela com scroll horizontal em mobile */}
      <div className="overflow-x-auto relative">
        {/* Indicador visual de scroll em mobile */}
        <div className="md:hidden absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-surface to-transparent pointer-events-none z-10" />

        <table className="w-full text-sm border-collapse min-w-[700px]">
          <thead>
            <tr className="border-b border-border">
              <Th label="Data" sortKey="date" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <th className="text-left px-4 py-3 text-[11px] tracking-[0.16em] font-semibold text-muted">
                DESCRIÇÃO / NSU
              </th>
              <Th label="Valor Adquirente" sortKey="amount_acq" current={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
              <Th label="Valor Banco" sortKey="amount_bank" current={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
              <Th label="Diferença" sortKey="diff" current={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
              <th className="text-left px-4 py-3 text-[11px] tracking-[0.16em] font-semibold text-muted">
                STATUS
              </th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-muted py-12 text-sm">
                  {search ? 'Nenhum resultado para essa busca.' : 'Nenhuma divergência encontrada.'}
                </td>
              </tr>
            ) : (
              paged.map((d, i) => <DivergenceRow key={i} item={d} rowIdx={i} />)
            )}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      {totalPages > 1 && (
        <div className="px-5 md:px-6 py-4 border-t border-border flex items-center justify-between gap-4">
          <span className="text-xs text-muted">
            {page * ITEMS_PER_PAGE + 1}–{Math.min((page + 1) * ITEMS_PER_PAGE, filtered.length)} de {filtered.length}
          </span>
          <div className="flex gap-2">
            <PaginationBtn disabled={page === 0} onClick={() => setPage(page - 1)} label="Anterior" />
            <PaginationBtn disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)} label="Próximo" />
          </div>
        </div>
      )}
    </div>
  );
}

function Th({
  label,
  sortKey,
  current,
  dir,
  onSort,
  align = 'left',
}: {
  label: string;
  sortKey: string;
  current: string;
  dir: SortDir;
  onSort: (k: 'date' | 'amount_acq' | 'amount_bank' | 'diff') => void;
  align?: 'left' | 'right';
}) {
  const active = current === sortKey;
  return (
    <th
      className={`px-4 py-3 text-[11px] tracking-[0.16em] font-semibold text-muted cursor-pointer select-none hover:text-text transition-colors ${align === 'right' ? 'text-right' : 'text-left'}`}
      onClick={() => onSort(sortKey as 'date' | 'amount_acq' | 'amount_bank' | 'diff')}
    >
      <span className="flex items-center gap-1" style={{ justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
        {label}
        <span className={active ? 'text-accent' : 'opacity-30'}>
          {!active ? '↕' : dir === 'asc' ? '↑' : '↓'}
        </span>
      </span>
    </th>
  );
}

function DivergenceRow({ item, rowIdx }: { item: DivergenceTransaction; rowIdx: number }) {
  const date = item.acquirer?.displayDate ?? item.bank?.displayDate ?? '-';
  const desc = item.acquirer?.description ?? item.bank?.description
    ?? item.acquirer?.id ?? item.bank?.id ?? '-';
  const amtAcq = item.acquirer ? formatBRL(item.acquirer.amount) : '-';
  const amtBank = item.bank ? formatBRL(item.bank.amount) : '-';

  let diffEl: React.ReactNode = '-';
  if (item.valueDiff !== undefined) {
    const neg = item.valueDiff < 0;
    diffEl = (
      <span style={{ color: neg ? '#f72662' : '#f59e0b' }}>
        {neg ? '-' : '+'}R$ {formatBRLPlain(Math.abs(item.valueDiff))}
      </span>
    );
  }

  const badge =
    item.divergenceType === 'value_diff'
      ? { label: 'Valor diferente', color: '#2a1520', border: '#f72662', text: '#f72662' }
      : item.divergenceType === 'only_acquirer'
      ? { label: 'Só na adquirente', color: '#1e1a0d', border: '#f59e0b', text: '#f59e0b' }
      : { label: 'Só no banco',       color: '#1a1c0d', border: '#a0a020', text: '#c5c535' };

  return (
    <tr
      className="border-b border-border transition-colors duration-100"
      style={{
        background: rowIdx % 2 === 0 ? '#161419' : '#1a1820',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(247,38,98,0.04)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = rowIdx % 2 === 0 ? '#161419' : '#1a1820')}
    >
      <td className="px-4 py-3 text-sm tabular-nums text-muted">{date}</td>
      <td className="px-4 py-3 text-sm max-w-[200px] truncate" title={desc}>{desc}</td>
      <td className="px-4 py-3 text-sm text-right tabular-nums">{amtAcq}</td>
      <td className="px-4 py-3 text-sm text-right tabular-nums">{amtBank}</td>
      <td className="px-4 py-3 text-sm text-right tabular-nums">{diffEl}</td>
      <td className="px-4 py-3">
        <span
          className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 border"
          style={{
            background: badge.color,
            borderColor: badge.border,
            color: badge.text,
            borderRadius: '2px',
          }}
        >
          {badge.label}
        </span>
      </td>
    </tr>
  );
}

function PaginationBtn({ disabled, onClick, label }: { disabled: boolean; onClick: () => void; label: string }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={[
        'text-xs px-3 py-1.5 border font-semibold tracking-wider uppercase transition-colors duration-150',
        disabled
          ? 'border-border text-[#3a3740] cursor-not-allowed'
          : 'border-border text-muted hover:border-accent hover:text-text',
      ].join(' ')}
      style={{ borderRadius: '2px' }}
    >
      {label}
    </button>
  );
}

/* ============================================================ */
/* BLOCO 3 — Conciliadas (colapsável)                           */
/* ============================================================ */

function MatchedBlock({ matched }: { matched: MatchedTransaction[] }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const paged = matched.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
  const totalPages = Math.ceil(matched.length / ITEMS_PER_PAGE);

  return (
    <div className="bg-surface border border-border" style={{ borderRadius: '2px' }}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-5 md:px-6 py-4 text-left group"
      >
        <span className="text-sm font-semibold text-muted group-hover:text-text transition-colors">
          Ver transações conciliadas ({matched.length.toLocaleString('pt-BR')})
        </span>
        <span
          className={`text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden
        >
          <ChevronIcon />
        </span>
      </button>

      {open && (
        <div className="border-t border-border">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-border">
                  {['Data', 'Descrição / NSU', 'Valor Adquirente', 'Valor Banco', 'Match'].map((h) => (
                    <th
                      key={h}
                      className={`px-4 py-3 text-[11px] tracking-[0.16em] font-semibold text-muted ${h.includes('Valor') ? 'text-right' : 'text-left'}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map((m, i) => (
                  <tr
                    key={i}
                    className="border-b border-border"
                    style={{ background: i % 2 === 0 ? '#161419' : '#1a1820' }}
                  >
                    <td className="px-4 py-3 text-sm tabular-nums text-muted">{m.acquirer.displayDate}</td>
                    <td className="px-4 py-3 text-sm max-w-[200px] truncate">
                      {m.acquirer.description ?? m.acquirer.id ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right tabular-nums">{formatBRL(m.acquirer.amount)}</td>
                    <td className="px-4 py-3 text-sm text-right tabular-nums">{formatBRL(m.bank.amount)}</td>
                    <td className="px-4 py-3">
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 border text-[#22c55e] border-[rgba(34,197,94,0.4)] bg-[#0d1f13]" style={{ borderRadius: '2px' }}>
                        {m.matchType === 'exact_id' ? 'ID exato'
                          : m.matchType === 'exact_value_date' ? 'Exato'
                          : m.matchType === 'value_d1' ? 'D+1'
                          : 'Janela'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="px-5 md:px-6 py-4 border-t border-border flex items-center justify-between gap-4">
              <span className="text-xs text-muted">
                {page * ITEMS_PER_PAGE + 1}–{Math.min((page + 1) * ITEMS_PER_PAGE, matched.length)} de {matched.length}
              </span>
              <div className="flex gap-2">
                <PaginationBtn disabled={page === 0} onClick={() => setPage(page - 1)} label="Anterior" />
                <PaginationBtn disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)} label="Próximo" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================ */
/* BLOCO 4 — Exportar                                           */
/* ============================================================ */

function ExportBlock({ result }: { result: ReconciliationResult }) {
  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <button
        onClick={() => exportDivergences(result)}
        className="flex-1 border border-accent text-accent font-bold text-sm uppercase tracking-wider px-6 py-3.5 hover:bg-accent hover:text-white transition-colors duration-150 text-center"
        style={{ borderRadius: '2px' }}
      >
        Exportar Divergências (.xlsx)
      </button>
      <button
        onClick={() => exportFullReport(result)}
        className="flex-1 bg-accent text-white font-bold text-sm uppercase tracking-wider px-6 py-3.5 hover:bg-accent-hover transition-colors duration-150 text-center"
        style={{ borderRadius: '2px' }}
      >
        Exportar Relatório Completo (.xlsx)
      </button>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Ícone                                                         */
/* ---------------------------------------------------------- */

function ChevronIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 5 L7 10 L12 5" strokeLinecap="square" />
    </svg>
  );
}
