import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminColleges() {
  const { t } = useLang();
  const [colleges, setColleges] = useState([]);
  const [name, setName] = useState('');
  const [emailDomain, setEmailDomain] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      setColleges((await api.admin.colleges()).colleges);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.admin.createCollege({ name, email_domain: emailDomain });
      setName('');
      setEmailDomain('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('colleges')}</h1>
      <ErrorBox message={error} onRetry={load} />
      <form onSubmit={submit} className="card space-y-4">
        <h2 className="font-bold">{t('addCollege')}</h2>
        <p className="text-sm text-slate-600">{t('collegeDomainHelp')}</p>
        <div>
          <label className="label" htmlFor="college-name">{t('collegeName')}</label>
          <input id="college-name" required maxLength={150} className="input" value={name}
            onChange={(event) => setName(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="college-domain">{t('collegeEmailDomain')}</label>
          <input id="college-domain" required maxLength={253} className="input" placeholder="college.edu"
            value={emailDomain} onChange={(event) => setEmailDomain(event.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? t('loading') : t('addCollege')}
        </button>
      </form>
      <section className="card space-y-3">
        <h2 className="font-bold">{t('colleges')}</h2>
        {colleges.length ? colleges.map((college) => (
          <div key={college.id} className="border-b border-slate-100 py-2 last:border-0">
            <p className="font-semibold">{college.name}</p>
            <p className="text-sm text-slate-600">{college.email_domain}</p>
          </div>
        )) : <p className="text-sm text-slate-500">{t('noData')}</p>}
      </section>
    </div>
  );
}
