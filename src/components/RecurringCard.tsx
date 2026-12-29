import React, { useState } from 'react';

interface RecurringItem {
  id: string;
  title: string;
  type: 'income' | 'expense' | 'investment';
  category: string;
  amount: number;
  day: number;
  paymentMethod: string;
  lastPostedMonth?: string;
}

interface RecurringCardProps {
  ui: any;
  items: RecurringItem[];
  categories: Array<{ name: string; type: string; essential?: boolean }>;
  paymentMethods: string[];
  selectedMonth: string;
  hideBalances: boolean;
  onSaveItems: (next: RecurringItem[]) => void;
  onPostOne: (item: RecurringItem) => void;
  onPostAllDue: (items: RecurringItem[]) => void;
  formatINR: (amt: number, hide?: boolean) => string;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function RecurringCard({
  ui,
  items,
  categories,
  paymentMethods,
  selectedMonth,
  hideBalances,
  onSaveItems,
  onPostOne,
  onPostAllDue,
  formatINR,
  showToast
}: RecurringCardProps) {
  const [open, setOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    type: 'expense' as 'income' | 'expense' | 'investment',
    category: 'Rent',
    amount: '',
    day: '1',
    paymentMethod: 'Auto-Debit'
  });

  const dueItems = items.filter((it) => it.lastPostedMonth !== selectedMonth);
  const catOptions = categories.filter((c) => c.type === form.type);

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const next: RecurringItem = {
      id: `rec_${Date.now()}`,
      title: form.title.trim(),
      type: form.type,
      category: form.category || (catOptions[0]?.name ?? 'Miscellaneous'),
      amount: amt,
      day: Math.min(31, Math.max(1, Number(form.day) || 1)),
      paymentMethod: form.paymentMethod || 'Auto-Debit'
    };
    onSaveItems([...items, next]);
    setForm({ title: '', type: 'expense', category: 'Rent', amount: '', day: '1', paymentMethod: 'Auto-Debit' });
    setFormOpen(false);
    showToast('Recurring entry added');
  };

  return (
    <div className={`rounded-3xl p-4 space-y-3 ${ui.card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-left flex items-center gap-2 min-w-0"
        >
          <span className="text-xs font-extrabold">Recurring &amp; Auto-SIPs</span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${dueItems.length > 0 ? ui.amberBadge : ui.surface}`}>
            {dueItems.length > 0 ? `${dueItems.length} due` : `${items.length} active`}
          </span>
        </button>
        <div className="flex items-center gap-2">
          {dueItems.length > 0 && (
            <button
              type="button"
              onClick={() => onPostAllDue(dueItems)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold ${ui.cta}`}
            >
              Post all due ({dueItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setFormOpen((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold ${ui.surface}`}
          >
            {formOpen ? 'Close' : '+ Add'}
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-2.5 pt-1 animate-minty-fade">
          {formOpen && (
            <form onSubmit={addItem} className={`p-3.5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 ${ui.surface}`}>
              <input
                type="text"
                placeholder="Label (e.g. Salary, Rent, SIP)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={`lg:col-span-2 px-3 py-2 rounded-xl text-xs ${ui.input}`}
                required
              />
              <select
                value={form.type}
                onChange={(e) => {
                  const t = e.target.value as 'income' | 'expense' | 'investment';
                  const first = categories.find((c) => c.type === t)?.name || 'Miscellaneous';
                  setForm({ ...form, type: t, category: first });
                }}
                className={`px-3 py-2 rounded-xl text-xs ${ui.input}`}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="investment">Investment</option>
              </select>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={`px-3 py-2 rounded-xl text-xs ${ui.input}`}
              >
                {catOptions.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Amount ₹"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^0-9.]/g, '') })}
                className={`px-3 py-2 rounded-xl text-xs tabular-nums ${ui.input}`}
                required
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Day"
                  value={form.day}
                  onChange={(e) => setForm({ ...form, day: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
                  className={`w-16 px-2.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`}
                />
                <button type="submit" className={`flex-1 py-2 rounded-xl text-xs ${ui.cta}`}>Save</button>
              </div>
            </form>
          )}

          {items.length === 0 ? (
            <p className={`text-[11px] py-2 ${ui.muted}`}>
              Save monthly Salary, Rent, SIPs, or Subscriptions to log them in one tap each month.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((it) => {
                const posted = it.lastPostedMonth === selectedMonth;
                return (
                  <div key={it.id} className={`p-3 rounded-2xl flex items-center justify-between gap-2 ${ui.surface}`}>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{it.title}</p>
                      <p className={`text-[10px] truncate ${ui.muted}`}>
                        {it.category} · Day {it.day} · {it.paymentMethod}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className={`text-xs font-extrabold ${it.type === 'income' ? ui.accentText : ui.outflowText}`}>
                        {it.type === 'income' ? '+' : '−'}{formatINR(it.amount, hideBalances)}
                      </span>
                      {posted ? (
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${ui.accentText}`}>Posted</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPostOne(it)}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${ui.cta}`}
                        >
                          Post
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onSaveItems(items.filter((x) => x.id !== it.id));
                          showToast('Recurring entry removed');
                        }}
                        className={`text-[10px] font-bold px-1.5 py-1 ${ui.muted} hover:text-[#B94A48]`}
                        aria-label="Delete recurring entry"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
