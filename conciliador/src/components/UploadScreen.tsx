import { useCallback, useRef, useState } from 'react';
import type { FileState, ColumnMapping } from '../types';

type Props = {
  acquirer: FileState | null;
  bank: FileState | null;
  onFile: (file: File, side: 'acquirer' | 'bank') => void;
  onStart: () => void;
  onUpdateMapping: (side: 'acquirer' | 'bank', mapping: Partial<ColumnMapping>) => void;
};

export default function UploadScreen({ acquirer, bank, onFile, onStart, onUpdateMapping }: Props) {
  const canStart =
    acquirer && !acquirer.parseError && acquirer.mapping.date && acquirer.mapping.amount &&
    bank    && !bank.parseError    && bank.mapping.date    && bank.mapping.amount;

  return (
    <div className="fade-in">
      {/* Dropzones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
        <Dropzone
          label="Extrato da Adquirente"
          sublabel="CSV exportado da Stone, Cielo, Rede, PagSeguro, Stripe ou qualquer outra"
          state={acquirer}
          onFile={(f) => onFile(f, 'acquirer')}
        />
        <Dropzone
          label="Extrato Bancário"
          sublabel="CSV exportado do seu banco (Itaú, Bradesco, Santander, C6, Nubank, etc.)"
          state={bank}
          onFile={(f) => onFile(f, 'bank')}
        />
      </div>

      {/* Configurador de colunas — aparece após os dois arquivos carregados */}
      {acquirer && bank && !acquirer.parseError && !bank.parseError && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8 fade-in">
          <MappingCard
            title="Colunas — Adquirente"
            fileState={acquirer}
            onChange={(m) => onUpdateMapping('acquirer', m)}
          />
          <MappingCard
            title="Colunas — Banco"
            fileState={bank}
            onChange={(m) => onUpdateMapping('bank', m)}
          />
        </div>
      )}

      {/* CTA */}
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={onStart}
          disabled={!canStart}
          className={[
            'px-10 py-4 font-bold text-sm uppercase tracking-widest transition-colors duration-150',
            canStart
              ? 'bg-accent text-white hover:bg-accent-hover cursor-pointer'
              : 'bg-[#26222c] text-[#4a4850] cursor-not-allowed',
          ].join(' ')}
          style={{ borderRadius: '2px' }}
        >
          Iniciar Conciliação
        </button>
        {!canStart && (acquirer || bank) && (
          <p className="text-xs text-muted">
            {(!acquirer || !bank)
              ? 'Suba os dois arquivos para continuar'
              : 'Mapeie as colunas de data e valor nos dois arquivos'}
          </p>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Dropzone                                                     */
/* ---------------------------------------------------------- */

function Dropzone({
  label,
  sublabel,
  state,
  onFile,
}: {
  label: string;
  sublabel: string;
  state: FileState | null;
  onFile: (f: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) onFile(file);
    },
    [onFile]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onFile(file);
      e.target.value = '';
    },
    [onFile]
  );

  const loaded = state && !state.parseError;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={[
        'relative border p-7 flex flex-col gap-4 cursor-pointer transition-colors duration-150 select-none',
        dragging
          ? 'border-accent bg-[#1f1823]'
          : loaded
          ? 'border-accent bg-[#1a1820]'
          : state?.parseError
          ? 'border-[#c0392b] bg-[#1d1618]'
          : 'border-border bg-surface hover:border-[#46414f]',
      ].join(' ')}
      style={{ borderRadius: '2px' }}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt,.ofx"
        className="hidden"
        onChange={handleChange}
      />

      <div className="text-[11px] tracking-[0.24em] font-semibold text-muted uppercase">
        {label}
      </div>

      {!state ? (
        <>
          <UploadIcon />
          <div>
            <p className="text-text font-semibold text-sm">
              Arraste o arquivo ou clique para selecionar
            </p>
            <p className="text-muted text-xs mt-1 leading-relaxed">{sublabel}</p>
          </div>
        </>
      ) : state.parseError ? (
        <div className="flex flex-col gap-2">
          <ErrorIcon />
          <p className="text-[#e05454] text-sm font-semibold">Erro ao ler arquivo</p>
          <p className="text-muted text-xs leading-relaxed">{state.parseError}</p>
          <p className="text-muted text-xs underline">Clique para tentar outro arquivo</p>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <CheckIcon />
          <div>
            <p className="text-text font-semibold text-sm truncate max-w-xs">
              {state.file.name}
            </p>
            <p className="text-muted text-xs mt-1">
              {(state.file.size / 1024).toFixed(1)} KB · {state.allRows.length} linhas
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Configurador de mapeamento de colunas                        */
/* ---------------------------------------------------------- */

const FIELD_LABELS: { key: keyof ColumnMapping; label: string; required: boolean }[] = [
  { key: 'date',        label: 'Data da transação',    required: true  },
  { key: 'amount',      label: 'Valor',                required: true  },
  { key: 'id',          label: 'Identificador / NSU',  required: false },
  { key: 'description', label: 'Descrição',            required: false },
];

function MappingCard({
  title,
  fileState,
  onChange,
}: {
  title: string;
  fileState: FileState;
  onChange: (m: Partial<ColumnMapping>) => void;
}) {
  const { headers, preview, mapping } = fileState;

  function update(key: keyof ColumnMapping, value: string) {
    onChange({ ...mapping, [key]: value || undefined });
  }

  return (
    <div
      className="bg-surface border border-border p-5 flex flex-col gap-5"
      style={{ borderRadius: '2px' }}
    >
      <div className="text-[11px] tracking-[0.22em] font-semibold text-muted uppercase">
        {title}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {FIELD_LABELS.map(({ key, label, required }) => (
          <div key={key} className="flex flex-col gap-1.5">
            <label className="text-xs text-muted flex items-center gap-1">
              {label}
              {required && <span className="text-accent text-[10px]">*</span>}
            </label>
            <select
              value={mapping[key] ?? ''}
              onChange={(e) => update(key, e.target.value)}
              className="dark-select text-sm px-3 py-2"
            >
              {!required && <option value="">— opcional —</option>}
              {required && <option value="">Selecione...</option>}
              {headers.map((h) => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {/* Preview das primeiras 3 linhas */}
      {preview.length > 0 && (
        <div className="overflow-x-auto">
          <table className="text-[11px] w-full border-collapse">
            <thead>
              <tr>
                {headers.map((h) => (
                  <th
                    key={h}
                    className="text-left text-[#4a4850] font-semibold px-2 py-1 border-b border-border whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.map((row, i) => (
                <tr key={i} className={i % 2 === 0 ? 'bg-bg' : 'bg-surface-2'}>
                  {headers.map((h) => (
                    <td
                      key={h}
                      className="px-2 py-1 text-muted whitespace-nowrap max-w-[120px] overflow-hidden text-ellipsis"
                    >
                      {row[h] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Ícones SVG inline                                            */
/* ---------------------------------------------------------- */

function UploadIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="#9a98a0" strokeWidth="1.5">
      <rect x="4" y="24" width="28" height="8" rx="1" />
      <path d="M12 16 L18 10 L24 16" strokeLinecap="square" />
      <line x1="18" y1="10" x2="18" y2="24" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="shrink-0 mt-0.5">
      <rect width="20" height="20" fill="#f72662" />
      <path d="M5 10 L9 14 L15 7" stroke="white" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="shrink-0">
      <rect width="20" height="20" fill="#c0392b" />
      <path d="M6 6 L14 14 M14 6 L6 14" stroke="white" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}
