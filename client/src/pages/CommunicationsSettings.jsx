import { useEffect, useState } from 'react';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox, Spinner } from '../components/ui.jsx';
import { api } from '../api/client.js';

export default function CommunicationsSettings() {
  const { t } = useLang();
  const [parentLinks, setParentLinks] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const data = await api.parentSharing.list();
    setParentLinks(data.parent_links || []);
  };
  useEffect(() => { load().catch((err) => setError(err.message)).finally(() => setLoading(false)); }, []);

  const updateParent = async (link, key, value) => {
    setError('');
    const next = { ...link, [key]: value };
    setParentLinks((links) => links.map((item) => item.id === link.id ? next : item));
    try {
      await api.parentSharing.update(link.id, {
        fees_enabled: next.fees_enabled,
        fee_portal_access_enabled: next.fee_portal_access_enabled,
      });
    } catch (err) {
      setError(err.message);
      await load();
    }
  };

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('parentSharing')}</h1>
      <ErrorBox message={error} />
      <section className="card space-y-3">
        <p className="text-sm text-slate-600">{t('parentSharingScope')}</p>
        {parentLinks.length === 0 ? <p className="text-sm text-slate-500">{t('noApprovedParents')}</p> : parentLinks.map((link) => (
          <div className="space-y-2 border-t pt-3" key={link.id}>
            <h2 className="font-semibold">{link.parent_name}</h2>
            {[
              ['fees_enabled', 'shareFeeReminders'],
              ['fee_portal_access_enabled', 'shareFeePortal'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 text-sm">
                <input className="mt-1" type="checkbox" checked={!!link[key]} onChange={(e) => updateParent(link, key, e.target.checked)} />
                <span>{t(label)}</span>
              </label>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
