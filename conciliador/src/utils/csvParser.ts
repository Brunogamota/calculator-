import Papa from 'papaparse';
import type { RawRow, ColumnMapping } from '../types';

export type ParseResult = {
  headers: string[];
  rows: RawRow[];
};

export type ParseError = {
  message: string;
  suggestion?: string;
};

function tryParse(file: File, encoding: string): Promise<ParseResult> {
  return new Promise((resolve, reject) => {
    Papa.parse<RawRow>(file, {
      header: true,
      encoding,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (result) => {
        if (!result.data || result.data.length === 0) {
          reject({ message: 'Arquivo vazio ou sem dados válidos.' });
          return;
        }
        // Check for garbage characters that indicate wrong encoding
        const sample = JSON.stringify(result.data.slice(0, 3));
        if (encoding === 'UTF-8' && /�/.test(sample)) {
          reject({ message: 'encoding_issue' });
          return;
        }
        const headers = (result.meta.fields ?? []).filter(Boolean);
        resolve({ headers, rows: result.data as RawRow[] });
      },
      error: (err) => reject({ message: err.message }),
    });
  });
}

export async function parseCSVFile(file: File): Promise<ParseResult> {
  try {
    return await tryParse(file, 'UTF-8');
  } catch (e) {
    const err = e as { message: string };
    if (err.message === 'encoding_issue') {
      // Retry with ISO-8859-1 (common in Brazilian bank exports)
      try {
        return await tryParse(file, 'ISO-8859-1');
      } catch {
        throw {
          message: 'Não foi possível ler o arquivo.',
          suggestion: 'Tente exportar como CSV com codificação UTF-8.',
        } as ParseError;
      }
    }
    // Separator hint
    if (err.message.includes('delimiter')) {
      throw {
        message: 'Separador inesperado.',
        suggestion: 'Parece que seu arquivo usa ponto e vírgula como separador. Tente exportar como CSV com vírgula.',
      } as ParseError;
    }
    throw { message: err.message } as ParseError;
  }
}

// Normalize header for pattern matching (strip accents, lowercase)
function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const DATE_HINTS = ['data', 'dt', 'date', 'datapagamento', 'datalanc', 'datatransacao', 'dtpagamento', 'dtlanc'];
const AMT_HINTS  = ['valor', 'amount', 'vlr', 'vl', 'vlpagamento', 'vltransacao', 'total', 'value', 'preco'];
const ID_HINTS   = ['nsu', 'tid', 'id', 'identificador', 'codigo', 'autorizacao', 'authorization', 'ref', 'code'];
const DESC_HINTS = ['descricao', 'description', 'historico', 'memo', 'obs', 'detalhe', 'estabelecimento', 'loja'];

function matchHints(header: string, hints: string[]): boolean {
  const h = norm(header);
  return hints.some((p) => h === p || h.startsWith(p) || h.includes(p));
}

export function detectMapping(headers: string[]): Partial<ColumnMapping> {
  const mapping: Partial<ColumnMapping> = {};
  for (const h of headers) {
    if (!mapping.date && matchHints(h, DATE_HINTS)) { mapping.date = h; continue; }
    if (!mapping.amount && matchHints(h, AMT_HINTS)) { mapping.amount = h; continue; }
    if (!mapping.id && matchHints(h, ID_HINTS)) { mapping.id = h; continue; }
    if (!mapping.description && matchHints(h, DESC_HINTS)) { mapping.description = h; continue; }
  }
  return mapping;
}
