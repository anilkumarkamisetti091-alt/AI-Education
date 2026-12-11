import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function StudentFees() {
  const { t } = useLang();
  const [fees, setFees] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.fees.mine().then((result) => setFees(result.fees))
      .catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('feeRecords')}</h1>
      <ErrorBox message={error} />
      {fees.length === 0 ? <div className="card text-sm text-slate-500">{t('noFeeRecords')}</div> : fees.map((fee) => (
        <article className="card space-y-2" key={fee.id}>
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="font-bold">{fee.description}</h2>
            <span className="font-semibold">{(fee.amount_paise / 100).toLocaleString(undefined, { style: 'currency', currency: fee.currency })}</span>
          </div>
          <p className="text-sm">{t('due')}: {fee.due_date} · {t(fee.status)}</p>
          {fee.status === 'paid' && <p className="text-sm text-green-700">{t('receipt')}: {fee.receipt_number} · {fee.received_at.slice(0, 10)}</p>}
        </article>
      ))}
    </div>
  );
}
