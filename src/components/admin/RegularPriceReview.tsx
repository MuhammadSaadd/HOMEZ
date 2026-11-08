'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';
import { MAX_REFERENCE_DISCOUNT_PERCENT, referencePercent, type RegularPriceProposal } from '@/lib/pricing';

type Decision = { status: 'approved' | 'rejected'; regular?: number; established_since?: string; evidence?: string; enabled?: boolean; note?: string; at: string };
type Ref = { id: string; sku: string; brand: string; model: string; price: number; old_price_egp: number | null; proposal: RegularPriceProposal; decision: Decision | null };
type Filter = 'pending' | 'approved' | 'rejected' | 'all';

const statusOf = (r: Ref) => (r.decision ? (r.decision.status === 'approved' ? (r.decision.enabled ? 'live' : 'approved_off') : 'rejected') : 'pending');

/**
 * Bulk review of tier-based regular-price proposals (owner only, inside Genuine offers).
 * A proposal is a calculation, not a price anyone paid: nothing reaches the storefront until the owner approves a
 * regular price as genuinely established, with the date it applied from and evidence. Every action is audit-logged.
 */
export default function RegularPriceReview({ ar, onChanged }: { ar: boolean; onChanged: () => void }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [refs, setRefs] = useState<Ref[]>([]);
  const [filter, setFilter] = useState<Filter>('pending');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [since, setSince] = useState('');
  const [evidence, setEvidence] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ references: Ref[] }>('/api/admin/offers?view=references');
      setRefs(r.references ?? []);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const regularOf = (r: Ref) => {
    const typed = edit[r.id];
    if (typed !== undefined) return Number(typed.replace(/,/g, ''));
    return r.decision?.regular ?? (r.proposal.ok ? r.proposal.regular : 0);
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return refs.filter((r) => {
      const st = statusOf(r);
      if (filter === 'pending' && st !== 'pending') return false;
      if (filter === 'approved' && st !== 'live' && st !== 'approved_off') return false;
      if (filter === 'rejected' && st !== 'rejected') return false;
      return !s || `${r.brand} ${r.model} ${r.sku}`.toLowerCase().includes(s);
    });
  }, [refs, filter, q]);
  const chosen = refs.filter((r) => sel[r.id]);

  async function act(action: 'reference_approve' | 'reference_reject' | 'reference_disable') {
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminApiJson<{ results: { ok: boolean; sku: string; error?: string }[] }>('/api/admin/offers', {
        method: 'POST',
        body: JSON.stringify({ action, items: chosen.map((x) => ({ id: x.id, price: x.price, regular: regularOf(x) })), established_since: since, evidence, confirm }),
      });
      const bad = r.results.filter((x) => !x.ok);
      setMsg({ ok: !bad.length, text: `${r.results.length - bad.length} ${tx('updated', 'اتحدث')}${bad.length ? ` — ${bad.map((b) => `${b.sku}: ${b.error}`).join('; ')}` : ''}` });
      setSel({});
      setEdit({});
      setConfirm(false);
      await load();
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  }

  const label: Record<string, string> = {
    pending: tx('Proposal — not shown', 'مقترح — مش ظاهر'),
    live: tx('Approved — shown', 'معتمد — ظاهر'),
    approved_off: tx('Approved — hidden', 'معتمد — مخفي'),
    rejected: tx('Rejected', 'مرفوض'),
  };
  const invalid = chosen.some((r) => { const v = regularOf(r); return !(Number.isInteger(v) && v > r.price) || referencePercent(r.price, v) > MAX_REFERENCE_DISCOUNT_PERCENT; });

  return (
    <details className="rounded-lg border border-gray-200 p-3">
      <summary className="cursor-pointer text-sm font-bold text-gray-800">
        {tx('Regular-price review', 'مراجعة الأسعار المعتادة')} ({refs.filter((r) => statusOf(r) === 'pending').length} {tx('pending', 'منتظر')})
      </summary>
      <p className="mt-2 text-xs text-gray-600">
        {tx(`Proposals follow the tier policy (under 1,000: +50–250; 1,000–15,000: +150–550; above 15,000: +500–1,500; max ${MAX_REFERENCE_DISCOUNT_PERCENT}%). A proposal is NOT a past price. Approve only a regular price that was really charged or established, with the date and evidence; only then is it shown crossed out. Selling prices never change here.`,
          `المقترحات حسب الشرائح (أقل من 1,000: +50–250؛ 1,000–15,000: +150–550؛ فوق 15,000: +500–1,500؛ بحد أقصى ${MAX_REFERENCE_DISCOUNT_PERCENT}%). المقترح مش سعر قديم. اعتمد بس السعر المعتاد اللي اتباع بيه فعلًا، مع التاريخ والدليل؛ ساعتها بس يظهر متشطب. سعر البيع مبيتغيرش من هنا.`)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(['pending', 'approved', 'rejected', 'all'] as Filter[]).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded border px-2 py-1 text-xs ${filter === f ? 'border-gray-800 font-bold' : 'border-gray-200'}`}>
            {{ pending: tx('Pending', 'منتظر'), approved: tx('Approved', 'معتمد'), rejected: tx('Rejected', 'مرفوض'), all: tx('All', 'الكل') }[f]}
          </button>
        ))}
        <input className="input-field flex-1 py-1 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Filter by brand / model / SKU', 'فلتر بالماركة / الموديل')} />
        <button type="button" className="text-xs underline" onClick={() => setSel(Object.fromEntries(shown.map((r) => [r.id, true])))}>{tx('Select shown', 'اختار الظاهر')}</button>
      </div>
      <div className="mt-2 max-h-80 overflow-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-white text-gray-500">
            <tr><th /><th className="text-start">{tx('Product', 'المنتج')}</th><th>{tx('Selling', 'البيع')}</th><th>{tx('Regular', 'المعتاد')}</th><th>{tx('Diff', 'الفرق')}</th><th>{tx('Status', 'الحالة')}</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const v = regularOf(r);
              const ok = Number.isInteger(v) && v > r.price;
              const pct = ok ? referencePercent(r.price, v) : 0;
              return (
                <tr key={r.id} className="border-t border-gray-100">
                  <td><input type="checkbox" checked={!!sel[r.id]} onChange={(e) => setSel({ ...sel, [r.id]: e.target.checked })} aria-label={r.sku} /></td>
                  <td className="py-1">{r.brand} {r.model}{!r.proposal.ok ? <span className="block text-amber-700">{r.proposal.reason}</span> : null}</td>
                  <td className="text-center">{r.price.toLocaleString()}</td>
                  <td className="text-center">
                    <input className="w-20 rounded border border-gray-200 px-1 py-0.5 text-center" inputMode="numeric" value={edit[r.id] ?? (v ? String(v) : '')}
                      onChange={(e) => setEdit({ ...edit, [r.id]: e.target.value })} />
                  </td>
                  <td className={`text-center ${pct > MAX_REFERENCE_DISCOUNT_PERCENT ? 'text-red-600' : ''}`}>{ok ? `${(v - r.price).toLocaleString()} (${pct}%)` : '—'}</td>
                  <td className="text-center">{label[statusOf(r)]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {chosen.length ? (
        <div className="mt-3 space-y-2 rounded border border-gray-200 bg-gray-50 p-2">
          <p className="text-sm font-semibold">{chosen.length} {tx('selected', 'مختار')}</p>
          <div className="flex flex-wrap gap-2">
            <label className="text-xs">{tx('Regular price applied since', 'السعر المعتاد مطبق من')}
              <input type="date" className="input-field ms-1 py-1" value={since} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setSince(e.target.value)} />
            </label>
            <input className="input-field flex-1 py-1 text-sm" value={evidence} onChange={(e) => setEvidence(e.target.value)}
              placeholder={tx('Evidence / note (e.g. “store price list Oct 2026, invoices on file”)', 'الدليل / ملاحظة (مثلاً: قائمة أسعار أكتوبر 2026 والفواتير موجودة)')} />
          </div>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5" />
            {tx('I confirm these regular prices were genuinely charged or established from the date above. They are not just calculated proposals.',
              'أؤكد إن الأسعار المعتادة دي اتباع بيها فعلًا أو اتطبقت من التاريخ ده، ومش مجرد أرقام مقترحة.')}
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={busy || !confirm || !since || evidence.trim().length < 10 || invalid} onClick={() => void act('reference_approve')}>
              {tx('Approve & show comparison', 'اعتماد وإظهار المقارنة')}
            </button>
            <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('reference_disable')}>{tx('Hide comparison', 'إخفاء المقارنة')}</button>
            <button type="button" className="px-3 py-1.5 text-sm text-red-600" disabled={busy} onClick={() => void act('reference_reject')}>{tx('Reject', 'رفض')}</button>
          </div>
        </div>
      ) : null}
      {msg ? <p className={`mt-2 text-xs font-semibold ${msg.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{msg.text}</p> : null}
    </details>
  );
}
