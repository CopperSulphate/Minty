import React, { useState } from 'react';

export interface RecurringItem {
  id: string;
  title: string;
  type: 'income' | 'expense' | 'investment';
  category: string;
  amount: number;
  day: number;
  paymentMethod: string;
  autoPost?: boolean;
  lastPostedMonth?: string;
  postedMonths?: string[];
}

export function isRecurringPostedForMonth(item: RecurringItem, yyyyMm: string): boolean {
  if (Array.isArray(item.postedMonths)) {
    return item.postedMonths.includes(yyyyMm);
  }
  return item.lastPostedMonth === yyyyMm;
}

export function markRecurringPosted(item: RecurringItem, yyyyMm: string): RecurringItem {
  const existing = Array.isArray(item.postedMonths)
    ? item.postedMonths
    : item.lastPostedMonth
    ? [item.lastPostedMonth]
    : [];
  const nextMonths = existing.includes(yyyyMm) ? existing : [...existing, yyyyMm];
  return { ...item, postedMonths: nextMonths, lastPostedMonth: yyyyMm };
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formErr, setFormErr] = useState('');
  const [form, setForm] = useState({
    title: '',
    type: 'expense' as 'income' | 'expense' | 'investment',
    category: 'Rent',
    amount: '',
    day: '1',
    paymentMethod: paymentMethods[0] || 'Auto-Debit',
    autoPost: false
  });

  const dueItems = items.filter((it) => !isRecurringPostedForMonth(it, selectedMonth));
  const catOptions = categories.filter((c) => c.type === form.type);

  const resetForm = () => {
    setEditingId(null);
    setFormErr('');
    setForm({
      title: '',
      type: 'expense',
      category: categories.find((c) => c.type === 'expense')?.name || 'Rent',
      amount: '',
      day: '1',
      paymentMethod: paymentMethods.includes('Auto-Debit') ? 'Auto-Debit' : (paymentMethods[0] || 'UPI'),
      autoPost: false
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const amt = Number(form.amount);
    if (!form.title.trim()) {
      setFormErr('Enter a label (e.g. Salary, Rent, SIP).');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormErr('Enter an amount greater than ₹0.');
      return;
    }
    const validCat = catOptions.some((c) => c.name === form.category)
      ? form.category
      : (catOptions[0]?.name || 'Miscellaneous');

    const base: RecurringItem = {
      id: editingId || `rec_${Date.now()}`,
      title: form.title.trim(),
      type: form.type,
      category: validCat,
      amount: amt,
      day: Math.min(31, Math.max(1, Number(form.day) || 1)),
      paymentMethod: form.paymentMethod || 'Auto-Debit',
      autoPost: Boolean(form.autoPost)
    };

    if (editingId) {
      onSaveItems(
        items.map((x) =>
          x.id === editingId
            ? { ...x, ...base, postedMonths: x.postedMonths, lastPostedMonth: x.lastPostedMonth }
            : x
        )
      );
      showToast('Recurring entry updated');
    } else {
      onSaveItems([...items, base]);
      showToast('Recurring entry added');
    }
    resetForm();
    setFormOpen(false);
  };

  return (
    <div className={`rounded-3xl p-4 space-y-3 ${ui.card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="text-left flex items-center gap-2 min-w-0 py-1"
        >
          <span className="text-xs font-extrabold">Recurring &amp; Auto-SIPs</span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${dueItems.length > 0 ? ui.amberBadge : ui.surface}`}>
            {dueItems.length > 0 ? `${dueItems.length} due` : `${items.length} active`}
          </span>
          <span className={`text-[10px] ${ui.muted}`}>{open ? '▲' : '▼'}</span>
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
              if (formOpen) {
                resetForm();
                setFormOpen(false);
              } else {
                resetForm();
                setFormOpen(true);
              }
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
            <form onSubmit={handleSave} className={`p-3.5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 ${ui.surface}`}>
              <input
                type="text"
                placeholder="Label (e.g. Salary, Rent, SIP)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={`lg:col-span-2 px-3 py-2 rounded-xl text-xs ${ui.input}`}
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
                value={catOptions.some((c) => c.name === form.category) ? form.category : (catOptions[0]?.name || '')}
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
              />
              <input
                type="text"
                inputMode="numeric"
                placeholder="Day (1-31)"
                value={form.day}
                onChange={(e) => setForm({ ...form, day: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
                className={`px-3 py-2 rounded-xl text-xs tabular-nums ${ui.input}`}
              />
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className={`lg:col-span-2 px-3 py-2 rounded-xl text-xs ${ui.input}`}
              >
                {paymentMethods.map((pm) => (
                  <option key={pm} value={pm}>{pm}</option>
                ))}
              </select>
              <label className="lg:col-span-2 flex items-center gap-2 text-[11px] font-semibold cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={form.autoPost}
                  onChange={(e) => setForm({ ...form, autoPost: e.target.checked })}
                  className="accent-[#7EE2B8]"
                />
                Auto-post on due date when app opens
              </label>
              <button type="submit" className={`lg:col-span-2 py-2 rounded-xl text-xs ${ui.cta}`}>
                {editingId ? 'Update' : 'Save'}
              </button>
              {formErr && <p className={`sm:col-span-2 lg:col-span-6 text-[11px] font-semibold ${ui.outflowText}`}>{formErr}</p>}
            </form>
          )}

          {items.length === 0 ? (
            <p className={`text-[11px] py-2 ${ui.muted}`}>
              Save monthly Salary, Rent, SIPs, or Subscriptions to log them automatically or in one tap.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((it) => {
                const posted = isRecurringPostedForMonth(it, selectedMonth);
                return (
                  <div key={it.id} className={`p-3 rounded-2xl flex items-center justify-between gap-2 ${ui.surface}`}>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {it.title}{' '}
                        {it.autoPost && (
                          <span className={`ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${ui.accentText}`}>AUTO</span>
                        )}
                      </p>
                      <p className={`text-[10px] truncate ${ui.muted}`}>
                        {it.category} · Day {it.day} · {it.paymentMethod}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      <span className={`text-xs font-extrabold ${it.type === 'income' ? ui.accentText : ui.outflowText}`}>
                        {it.type === 'income' ? '+' : '−'}{formatINR(it.amount, hideBalances)}
                      </span>
                      {posted ? (
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${ui.accentText}`}>Posted</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPostOne(it)}
                          className={`text-[10px] font-bold px-2.5 py-1.5 rounded-full ${ui.cta}`}
                        >
                          Post
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(it.id);
                          setForm({
                            title: it.title,
                            type: it.type,
                            category: it.category,
                            amount: String(it.amount),
                            day: String(it.day),
                            paymentMethod: it.paymentMethod || 'Auto-Debit',
                            autoPost: Boolean(it.autoPost)
                          });
                          setFormOpen(true);
                        }}
                        className={`text-[10px] font-bold px-2 py-1.5 rounded-lg ${ui.muted} hover:opacity-100`}
                        aria-label={`Edit ${it.title}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveItems(items.filter((x) => x.id !== it.id));
                          showToast('Recurring entry removed');
                        }}
                        className={`text-xs font-bold px-2 py-1.5 rounded-lg ${ui.muted} ${ui.isDark ? 'hover:text-[#E37B75]' : 'hover:text-[#B94A48]'}`}
                        aria-label={`Delete ${it.title}`}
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
