export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatBRLPlain(value: number): string {
  return Math.abs(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isoToDisplay(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function addDaysToIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

// Parses many date formats commonly found in Brazilian CSV exports
export function parseDate(value: string): { iso: string; display: string } | null {
  const s = value.trim();
  if (!s) return null;

  let match: RegExpMatchArray | null;

  // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const d = new Date(+match[1], +match[2] - 1, +match[3]);
    if (!isNaN(d.getTime())) {
      const iso = `${match[1]}-${match[2]}-${match[3]}`;
      return { iso, display: `${match[3]}/${match[2]}/${match[1]}` };
    }
  }

  // DD/MM/YYYY
  match = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) {
    const d = new Date(+match[3], +match[2] - 1, +match[1]);
    if (!isNaN(d.getTime())) {
      const iso = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      return { iso, display: `${match[1].padStart(2,'0')}/${match[2].padStart(2,'0')}/${match[3]}` };
    }
  }

  // DD-MM-YYYY
  match = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (match) {
    const d = new Date(+match[3], +match[2] - 1, +match[1]);
    if (!isNaN(d.getTime())) {
      const iso = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      return { iso, display: `${match[1].padStart(2,'0')}/${match[2].padStart(2,'0')}/${match[3]}` };
    }
  }

  // Fallback: JS Date parse (covers ISO 8601 variants, RFC 2822, etc.)
  const ts = new Date(s);
  if (!isNaN(ts.getTime())) {
    const iso = isoDate(ts);
    return { iso, display: isoToDisplay(iso) };
  }

  return null;
}

// Parses Brazilian and international currency strings to float
export function parseAmount(value: string): number {
  if (!value) return 0;
  let s = value.trim().replace(/R\$\s?/, '').trim();

  // Negative: parens notation (1.234,56)
  const negative = s.startsWith('-') || (s.startsWith('(') && s.endsWith(')'));
  s = s.replace(/[()]/g, '').replace(/^-/, '').trim();

  let result: number;

  // Brazilian format: 1.234,56 (dot = thousands, comma = decimal)
  if (/^\d{1,3}(\.\d{3})*,\d{2}$/.test(s)) {
    result = parseFloat(s.replace(/\./g, '').replace(',', '.'));
  }
  // International: 1,234.56 (comma = thousands, dot = decimal)
  else if (/^\d{1,3}(,\d{3})*\.\d{2}$/.test(s)) {
    result = parseFloat(s.replace(/,/g, ''));
  }
  // Has comma but no dot — treat comma as decimal
  else if (s.includes(',') && !s.includes('.')) {
    result = parseFloat(s.replace(',', '.'));
  }
  // Anything else: strip non-numeric except dot/minus
  else {
    result = parseFloat(s.replace(/[^\d.]/g, ''));
  }

  return isNaN(result) ? 0 : (negative ? -result : result);
}

// Amount to integer cents — avoids float key collisions
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}
