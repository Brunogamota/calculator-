export default function ProcessingScreen({
  progress,
  label,
}: {
  progress: number;
  label: string;
}) {
  return (
    <div className="fade-in flex flex-col items-center justify-center py-32 text-center">
      <div className="text-[11px] tracking-[0.28em] font-semibold text-muted mb-8 uppercase">
        Processando
      </div>

      <p className="font-semibold text-xl md:text-2xl text-text min-h-[2em] transition-all duration-300">
        {label}
      </p>

      <div className="mt-10 w-full max-w-md">
        <div className="h-[2px] w-full bg-border overflow-hidden">
          <div
            className="h-full bg-accent transition-all duration-150 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-3 text-xs text-muted tabular-nums">
          {Math.round(progress)}%
        </div>
      </div>
    </div>
  );
}
