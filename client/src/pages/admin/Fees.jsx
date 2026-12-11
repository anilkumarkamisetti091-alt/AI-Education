import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminFees() {
  const { t } = useLang();
  const [fees, setFees] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ student_id: '', description: '', amount: '', due_date: '' });
  const [receipts, setReceipts] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const data = await api.fees.adminList();
    setFees(data.fees);
    setStudents(data.students);
  };
  useEffect(() => { load().catch((err) => setError(err.message)).finally(() => setLoading(false)); }, []);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.fees.create(form);
      setForm({ student_id: '', description: '', amount: '', due_date: '' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const receive = async (e, feeId) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.fees.receive(feeId, receipts[feeId] || {});
      setReceipts((items) => ({ ...items, [feeId]: { receipt_number: '', received_date: '' } }));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('feeManagement')}</h1>
      <p className="text-sm text-slate-600">{t('feePrivacy')}</p>
      <ErrorBox message={error} />
      <form onSubmit={create} className="card grid gap-3 sm:grid-cols-2">
        <label className="text-sm">{t('student')}
          <select className="input mt-1" required value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
            <option value="" disabled>{t('chooseStudent')}</option>
            {students.map((student) => <option key={student.id} value={student.id}>{student.name} · {student.email}</option>)}
          </select>
        </label>
        <label className="text-sm">{t('feeDescription')}
          <input className="input mt-1" required maxLength={150} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </label>
        <label className="text-sm">{t('amountInr')}
          <input className="input mt-1" type="number" min="0.01" max="99999999.99" step="0.01" required value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </label>
        <label className="text-sm">{t('dueDate')}
          <input className="input mt-1" type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        </label>
        <button className="btn btn-primary sm:col-span-2" disabled={saving}>{t('addFee')}</button>
      </form>

      <section className="space-y-3">
        <h2 className="font-bold">{t('feeRecords')}</h2>
        {fees.length === 0 ? <div className="card text-sm text-slate-500">{t('noFeeRecords')}</div> : fees.map((fee) => (
          <article className="card space-y-3" key={fee.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <div><h3 className="font-bold">{fee.student_name} · {fee.description}</h3><p className="text-sm">{t('due')}: {fee.due_date}</p></div>
              <div className="text-right">
                <p className="font-semibold">{(fee.amount_paise / 100).toLocaleString(undefined, { style: 'currency', currency: fee.currency })}</p>
                <p className="text-sm">{t(fee.status)}</p>
              </div>
            </div>
            {fee.status === 'paid' ? <p className="text-sm text-green-700">{t('receipt')}: {fee.receipt_number} · {fee.received_at.slice(0, 10)}</p> : (
              <form onSubmit={(e) => receive(e, fee.id)} className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                <input className="input" required maxLength={80} placeholder={t('receiptNumber')}
                  value={receipts[fee.id]?.receipt_number || ''}
                  onChange={(e) => setReceipts({ ...receipts, [fee.id]: { ...receipts[fee.id], receipt_number: e.target.value } })} />
                <input className="input" type="date" aria-label={t('receiptDate')}
                  value={receipts[fee.id]?.received_date || ''}
                  onChange={(e) => setReceipts({ ...receipts, [fee.id]: { ...receipts[fee.id], received_date: e.target.value } })} />
                <button className="btn btn-secondary" disabled={saving}>{t('markReceived')}</button>
              </form>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
