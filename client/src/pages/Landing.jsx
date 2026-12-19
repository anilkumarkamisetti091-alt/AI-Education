import { Link } from 'react-router-dom';
import { useLang } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import LanguageToggle from '../components/LanguageToggle.jsx';

export default function Landing() {
  const { t } = useLang();
  const { user } = useAuth();
  const professorPending = user?.role === 'professor' && !user.verified;
  const features = [['🤖', 'f1t', 'f1d'], ['👩‍🏫', 'f2t', 'f2d'], ['🏫', 'f5t', 'f5d'], ['📝', 'f3t', 'f3d'], ['🧭', 'f6t', 'f6d'], ['👪', 'f4t', 'f4d']];

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <span className="text-xl font-bold text-indigo-600">🎓 {t('appName')}</span>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          {user
            ? <Link to={professorPending ? '/account' : `/${user.role}`} className="btn btn-primary">
              {professorPending ? t('account') : t('dashboard')}
            </Link>
            : <><Link to="/login" className="btn btn-secondary">{t('login')}</Link><Link to="/register" className="btn btn-primary">{t('register')}</Link></>}
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="text-4xl font-extrabold leading-tight text-slate-900 sm:text-5xl">{t('heroTitle')}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">{t('heroSub')}</p>
        {professorPending && <p className="mx-auto mt-4 max-w-2xl text-sm text-amber-800">{t('professorPending')}</p>}
        <Link to={user ? (professorPending ? '/account' : `/${user.role}`) : '/register'} className="btn btn-primary mt-8 px-6 py-3 text-base">
          {professorPending ? t('account') : t('getStarted')}
        </Link>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(([icon, title, desc]) => (
          <div key={title} className="card text-center">
            <div className="text-4xl">{icon}</div>
            <h3 className="mt-3 font-bold">{t(title)}</h3>
            <p className="mt-2 text-sm text-slate-600">{t(desc)}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
