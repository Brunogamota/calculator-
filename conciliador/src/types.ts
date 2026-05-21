export type RawRow = Record<string, string>;

export type ColumnMapping = {
  date: string;
  amount: string;
  id?: string;
  description?: string;
};

export type ParsedTransaction = {
  idx: number;
  dateStr: string; // YYYY-MM-DD for comparison
  displayDate: string; // DD/MM/YYYY for display
  amount: number;
  id?: string;
  description?: string;
};

export type MatchType =
  | 'exact_id'
  | 'exact_value_date'
  | 'value_d1'
  | 'value_window'
  | 'possible_duplicate';

export type DivergenceType = 'value_diff' | 'only_acquirer' | 'only_bank';

export type MatchedTransaction = {
  kind: 'matched';
  matchType: MatchType;
  acquirer: ParsedTransaction;
  bank: ParsedTransaction;
};

export type DivergenceTransaction = {
  kind: 'divergence';
  divergenceType: DivergenceType;
  acquirer?: ParsedTransaction;
  bank?: ParsedTransaction;
  valueDiff?: number;
};

export type ReconciliationResult = {
  matched: MatchedTransaction[];
  divergences: DivergenceTransaction[];
  totalDivergenceValue: number;
};

export type WorkerProgress = {
  type: 'progress';
  percent: number;
  label: string;
};

export type WorkerResult = {
  type: 'result';
  data: ReconciliationResult;
};

export type WorkerError = {
  type: 'error';
  message: string;
};

export type WorkerMessage = WorkerProgress | WorkerResult | WorkerError;

export type WorkerInput = {
  acquirerRows: RawRow[];
  bankRows: RawRow[];
  acquirerMapping: ColumnMapping;
  bankMapping: ColumnMapping;
};

export type FileState = {
  file: File;
  headers: string[];
  preview: RawRow[];
  allRows: RawRow[];
  mapping: Partial<ColumnMapping>;
  parseError?: string;
};

export type AppState =
  | { screen: 'upload' }
  | { screen: 'processing' }
  | { screen: 'result'; result: ReconciliationResult };
