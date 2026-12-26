import type { Expense, SpentKind } from '@/data/types';

type Line = { what: string; detail: string; amount: string };
type Report = { society: string; title: string; total: Line; kinds: Line[]; each: string; expenses: Line[]; made: string };

const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const row = ({ what, detail, amount }: Line) => `<tr><td>${safe(what)}${detail ? `<div class="detail">${safe(detail)}</div>` : ''}</td><td class="amount">${safe(amount)}</td></tr>`;

/** A month's expenses as one page to print or send. The words come in the reader's language. */
export function reportPage({ society, title, total, kinds, each, expenses, made }: Report) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${safe(`${society}. ${title}`)}</title><style>
@page { size: A4; margin: 18mm; }
body { font-family: "Noto Sans", "Noto Sans Bengali", "Noto Sans Devanagari", sans-serif; font-size: 22px; line-height: 1.5; color: #1F3530; }
h1 { font-size: 36px; margin: 0; } h2 { font-size: 26px; margin: 28px 0 6px; } .society { font-size: 24px; margin: 0; }
table { width: 100%; border-collapse: collapse; } td { border-top: 1px solid #C9D3CE; padding: 10px 0; vertical-align: top; } tr { break-inside: avoid; }
.amount { text-align: right; white-space: nowrap; font-weight: 600; } .detail { color: #4F625C; font-size: 20px; } .total td { font-size: 28px; font-weight: 700; } .made { margin-top: 28px; color: #4F625C; font-size: 18px; }
</style></head><body><p class="society">${safe(society)}</p><h1>${safe(title)}</h1><br>
<table class="total">${row(total)}</table><br><table>${kinds.map(row).join('')}</table>
<h2>${safe(each)}</h2><table>${expenses.map(row).join('')}</table><p class="made">${safe(made)}</p></body></html>`;
}

/** Every expense of the month that counts, by day. Cancelled ones stay in the app but not in the report. */
export const reported = (kinds: { kind: SpentKind; expenses: Expense[] }[]) =>
  kinds.flatMap((k) => k.expenses.filter((e) => !e.cancelled)).sort((a, b) => a.paidOn.localeCompare(b.paidOn));
