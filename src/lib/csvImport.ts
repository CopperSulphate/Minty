/**
 * Zero-dependency CSV Bank Statement parser with auto column detection
 * and duplicate filtering for Minty Ledger imports.
 */
export interface ParsedTx {
  id: string;
  date: string;
  type: 'income' | 'expense' | 'investment';
  category: string;
  amount: number;
  paymentMethod: string;
  note: string;
  isEssential: boolean;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim().replace(/['"]/g, '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

function guessCategory(note: string, type: 'income' | 'expense' | 'investment'): string {
  if (type === 'income') return 'Income';
  if (type === 'investment') return 'Investments';
  const n = note.toLowerCase();
  if (/swiggy|zomato|cafe|coffee|restaurant|dining|kfc|mcd|pizza/.test(n)) return 'Dining';
  if (/blinkit|zepto|instamart|dmart|bigbasket|grocery|supermarket/.test(n)) return 'Groceries';
  if (/uber|ola|rapido|metro|fuel|petrol|diesel|irctc|flight/.test(n)) return 'Transport';
  if (/rent|broker|landlord/.test(n)) return 'Rent';
  if (/electricity|jio|airtel|wifi|broadband|gas|recharge|bill/.test(n)) return 'Utilities';
  if (/netflix|spotify|prime|youtube|hotstar|icloud|subscription/.test(n)) return 'Subscriptions';
  if (/amazon|flipkart|myntra|ajio|zudio|mall|shopping/.test(n)) return 'Shopping';
  if (/pharmacy|apollo|hospital|clinic|medical|doctor|health/.test(n)) return 'Health';
  if (/emi|loan|bajaj|hdfc.*emi/.test(n)) return 'EMIs';
  if (/sip|mutual|zerodha|groww|kuvera|ppf|nps/.test(n)) return 'Investments';
  return 'Miscellaneous';
}

export function parseCsvTransactions(
  csvText: string,
  existingTxs: Array<{ date?: string; amount?: number; note?: string }>
): { added: ParsedTx[]; skippedDuplicates: number } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return { added: [], skippedDuplicates: 0 };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (re: RegExp) => headers.findIndex((h) => re.test(h));

  const dateIdx = findCol(/date/);
  const noteIdx = findCol(/note|desc|narration|particular|merchant|remark/);
  const amountIdx = findCol(/^amount|amount_inr|txn.*amount/);
  const debitIdx = findCol(/debit|withdrawal|dr\b/);
  const creditIdx = findCol(/credit|deposit|cr\b/);
  const typeIdx = findCol(/^type/);
  const catIdx = findCol(/category/);
  const pmIdx = findCol(/payment|method|mode/);

  if (dateIdx < 0 || (amountIdx < 0 && debitIdx < 0 && creditIdx < 0)) {
    return { added: [], skippedDuplicates: 0 };
  }

  const seen = new Set(
    existingTxs.map((t) => `${t.date}|${Math.round(Number(t.amount) || 0)}|${(t.note || '').trim().toLowerCase()}`)
  );

  const added: ParsedTx[] = [];
  let skippedDuplicates = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const date = normalizeDate(cols[dateIdx] || '');
    if (!date) continue;

    let amount = 0;
    let type: 'income' | 'expense' | 'investment' = 'expense';

    if (amountIdx >= 0 && cols[amountIdx]) {
      const rawAmt = Number(cols[amountIdx].replace(/[^0-9.\-]/g, ''));
      if (!Number.isFinite(rawAmt) || rawAmt === 0) continue;
      amount = Math.abs(rawAmt);
      const tVal = typeIdx >= 0 ? (cols[typeIdx] || '').toLowerCase() : '';
      if (tVal === 'income' || tVal === 'credit' || rawAmt > 0 && /cr|salary|refund/.test(tVal)) type = 'income';
      else if (tVal === 'investment') type = 'investment';
      else type = rawAmt > 0 && !tVal && /salary|credited|refund/.test((cols[noteIdx] || '').toLowerCase()) ? 'income' : 'expense';
    } else {
      const dr = debitIdx >= 0 ? Number((cols[debitIdx] || '').replace(/[^0-9.]/g, '')) : 0;
      const cr = creditIdx >= 0 ? Number((cols[creditIdx] || '').replace(/[^0-9.]/g, '')) : 0;
      if (dr > 0) {
        amount = dr;
        type = 'expense';
      } else if (cr > 0) {
        amount = cr;
        type = 'income';
      } else {
        continue;
      }
    }

    const note = noteIdx >= 0 ? (cols[noteIdx] || '').replace(/^'+/, '').slice(0, 120) : 'Imported entry';
    if (type === 'expense' && /sip|mutual fund|zerodha|groww|ppf|nps/i.test(note)) {
      type = 'investment';
    }

    const key = `${date}|${Math.round(amount)}|${note.trim().toLowerCase()}`;
    if (seen.has(key)) {
      skippedDuplicates++;
      continue;
    }
    seen.add(key);

    const category =
      catIdx >= 0 && cols[catIdx] ? cols[catIdx].replace(/^'+/, '').trim() : guessCategory(note, type);
    const paymentMethod = pmIdx >= 0 && cols[pmIdx] ? cols[pmIdx].replace(/^'+/, '').trim() : 'UPI';

    added.push({
      id: `tx_csv_${Date.now()}_${i}`,
      date,
      type,
      category,
      amount: Math.round(amount * 100) / 100,
      paymentMethod,
      note,
      isEssential: ['Rent', 'Groceries', 'Utilities', 'Transport', 'Health', 'EMIs', 'Insurance', 'Family Support'].includes(category)
    });
  }

  return { added, skippedDuplicates };
}
