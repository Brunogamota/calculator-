import { useCallback, useRef, useState } from 'react';
import type { AppState, FileState, ReconciliationResult, WorkerMessage } from './types';
import { parseCSVFile, detectMapping } from './utils/csvParser';
import UploadScreen from './components/UploadScreen';
import ProcessingScreen from './components/ProcessingScreen';
import ResultScreen from './components/ResultScreen';

export default function App() {
  const [state, setState] = useState<AppState>({ screen: 'upload' });
  const [acquirer, setAcquirer] = useState<FileState | null>(null);
  const [bank, setBank] = useState<FileState | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const workerRef = useRef<Worker | null>(null);

  const handleFile = useCallback(async (file: File, side: 'acquirer' | 'bank') => {
    const setter = side === 'acquirer' ? setAcquirer : setBank;
    try {
      const { headers, rows } = await parseCSVFile(file);
      const mapping = detectMapping(headers);
      setter({
        file,
        headers,
        preview: rows.slice(0, 3),
        allRows: rows,
        mapping,
      });
    } catch (e) {
      const err = e as { message: string; suggestion?: string };
      setter({
        file,
        headers: [],
        preview: [],
        allRows: [],
        mapping: {},
        parseError: err.suggestion
          ? `${err.message} ${err.suggestion}`
          : err.message,
      });
    }
  }, []);

  const handleStart = useCallback(() => {
    if (!acquirer || !bank) return;
    const am = acquirer.mapping;
    const bm = bank.mapping;
    if (!am.date || !am.amount || !bm.date || !bm.amount) return;

    setState({ screen: 'processing' });
    setProgress(0);
    setProgressLabel('Iniciando...');

    workerRef.current?.terminate();
    const worker = new Worker(
      new URL('./workers/conciliation.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const msg = e.data;
      if (msg.type === 'progress') {
        setProgress(msg.percent);
        setProgressLabel(msg.label);
      } else if (msg.type === 'result') {
        setState({ screen: 'result', result: msg.data as ReconciliationResult });
        worker.terminate();
      } else if (msg.type === 'error') {
        console.error('Worker error:', msg.message);
        setState({ screen: 'upload' });
        worker.terminate();
      }
    };

    worker.postMessage({
      acquirerRows: acquirer.allRows,
      bankRows: bank.allRows,
      acquirerMapping: am,
      bankMapping: bm,
    });
  }, [acquirer, bank]);

  const handleReset = useCallback(() => {
    workerRef.current?.terminate();
    setAcquirer(null);
    setBank(null);
    setState({ screen: 'upload' });
  }, []);

  return (
    <div className="min-h-screen bg-bg text-text font-sans">
      {/* Header — sempre visível */}
      <Header onReset={state.screen === 'result' ? handleReset : undefined} />

      <main className="max-w-6xl mx-auto px-5 md:px-8 pb-20">
        {state.screen === 'upload' && (
          <UploadScreen
            acquirer={acquirer}
            bank={bank}
            onFile={handleFile}
            onStart={handleStart}
            onUpdateMapping={(side, mapping) => {
              if (side === 'acquirer') setAcquirer((p) => p ? { ...p, mapping } : null);
              else setBank((p) => p ? { ...p, mapping } : null);
            }}
          />
        )}
        {state.screen === 'processing' && (
          <ProcessingScreen progress={progress} label={progressLabel} />
        )}
        {state.screen === 'result' && (
          <ResultScreen result={(state as { screen: 'result'; result: ReconciliationResult }).result} />
        )}
      </main>

      <Footer />
    </div>
  );
}

function Header({ onReset }: { onReset?: () => void }) {
  return (
    <header className="relative overflow-hidden mb-10 md:mb-14">
      {/* Faixa diagonal de assinatura */}
      <div
        aria-hidden
        className="absolute pointer-events-none"
        style={{
          left: '-5%',
          right: '-5%',
          top: '30%',
          height: '90px',
          background:
            'linear-gradient(115deg, #f72662 0%, rgba(247,38,98,0.6) 28%, rgba(247,38,98,0.15) 55%, transparent 82%)',
          transform: 'rotate(-6deg)',
          transformOrigin: 'left center',
        }}
      />
      <div className="relative z-10 max-w-6xl mx-auto px-5 md:px-8 pt-10 pb-8 flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-4">
            <span
              className="block w-2 h-2 bg-accent"
              style={{ transform: 'rotate(45deg)' }}
            />
            <span className="text-xs font-bold tracking-[0.22em] text-muted uppercase">
              Reborn · rebornpay.io
            </span>
          </div>
          <h1
            className="font-black text-text text-3xl md:text-5xl leading-tight"
            style={{ fontWeight: 900, wordSpacing: '0.05em' }}
          >
            Conciliador de Pagamentos
          </h1>
          <p className="mt-3 text-muted text-base md:text-lg max-w-2xl leading-relaxed">
            Sobe o CSV da adquirente e o extrato do banco. A gente cruza e
            mostra onde o dinheiro não bateu.
          </p>
        </div>
        {onReset && (
          <button
            onClick={onReset}
            className="shrink-0 border border-border text-muted text-xs font-semibold uppercase tracking-wider px-4 py-2.5 hover:border-accent hover:text-text transition-colors duration-150 mt-1"
            style={{ borderRadius: '2px' }}
          >
            Nova conciliação
          </button>
        )}
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border mt-16">
      <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 text-center space-y-1">
        <p className="text-[13px]" style={{ color: '#4a4850' }}>
          Ferramenta gratuita desenvolvida pela Reborn · rebornpay.io
        </p>
        <p className="text-[12px]" style={{ color: '#38363d' }}>
          Nenhum dado é enviado a servidores. Todo o processamento acontece no
          seu navegador.
        </p>
      </div>
    </footer>
  );
}
