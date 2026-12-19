import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLang } from '../../context/LanguageContext.jsx';
import { ErrorBox, Spinner } from '../../components/ui.jsx';

const DEMAND_STYLE = {
  'Very High': 'bg-emerald-100 text-emerald-800',
  High: 'bg-indigo-100 text-indigo-800',
  Growing: 'bg-sky-100 text-sky-800',
  'Steady & High': 'bg-indigo-100 text-indigo-800',
  'Steady & Growing': 'bg-teal-100 text-teal-800',
  Specialized: 'bg-amber-100 text-amber-800',
  Competitive: 'bg-rose-100 text-rose-800',
};

function readSaved(storageKey) {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function CareerGuides() {
  const { user } = useAuth();
  const { t, lang } = useLang();
  const bookmarkKey = `ec_saved_careers_${user?.id || 'guest'}`;

  const [tab, setTab] = useState('explore');
  const [guides, setGuides] = useState([]);
  const [streams, setStreams] = useState([]);
  const [stages, setStages] = useState([]);
  const [loadingGuides, setLoadingGuides] = useState(true);
  const [guideError, setGuideError] = useState('');

  const [search, setSearch] = useState('');
  const [stream, setStream] = useState('all');
  const [stage, setStage] = useState('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState(() => readSaved(bookmarkKey));
  const [selectedGuide, setSelectedGuide] = useState(null);

  // AI Career Roadmap state
  const [form, setForm] = useState({
    currentStage: 'after_12',
    stream: '',
    interests: '',
    strengths: '',
    targetCareer: '',
  });
  const [roadmap, setRoadmap] = useState(null);
  const [roadmapMeta, setRoadmapMeta] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [roadmapError, setRoadmapError] = useState('');

  const loadGuides = () => {
    setLoadingGuides(true);
    setGuideError('');
    api.careers.guides()
      .then((d) => {
        setGuides(d.guides || []);
        setStreams(d.streams || []);
        setStages(d.stages || []);
      })
      .catch((e) => setGuideError(e.message))
      .finally(() => setLoadingGuides(false));
  };

  useEffect(() => {
    loadGuides();
    api.careers.myRoadmap()
      .then((d) => {
        setRoadmap(d.roadmap);
        setRoadmapMeta({ created_at: d.created_at });
        if (d.profile) setForm((prev) => ({ ...prev, ...d.profile }));
      })
      .catch(() => {}); // 404 = no saved roadmap yet
  }, []);

  const toggleSave = (id) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        globalThis.localStorage?.setItem(bookmarkKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors (private browsing / low-storage devices).
      }
      return next;
    });
  };

  const streamLabel = (id) => streams.find((s) => s.id === id)?.label || id.replace(/_/g, ' ');
  const stageLabel = (id) => stages.find((s) => s.id === id)?.label || id.replace(/_/g, ' ');

  const visibleGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guides.filter((g) => {
      if (savedOnly && !savedIds.includes(g.id)) return false;
      if (stream !== 'all' && g.stream !== stream && !(g.streams || []).includes(stream)) return false;
      if (stage !== 'all' && !(g.stages || []).includes(stage)) return false;
      if (q) {
        const hay = [
          g.title, g.tagline, g.overview, g.stream,
          ...(g.streams || []), ...(g.core_skills || []), ...(g.key_subjects || []),
          ...(g.entrance_exams || []), ...(g.roles || []),
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [guides, search, stream, stage, savedOnly, savedIds]);

  const startRoadmapFor = (guide) => {
    setForm((prev) => ({
      ...prev,
      targetCareer: guide.title,
      stream: prev.stream || guide.key_subjects?.slice(0, 2).join(', ') || streamLabel(guide.stream),
    }));
    setSelectedGuide(null);
    setTab('roadmap');
  };

  const submitRoadmap = async (e) => {
    e.preventDefault();
    setRoadmapError('');
    setGenerating(true);
    try {
      const data = await api.careers.generateRoadmap({ ...form, language: lang });
      setRoadmap(data.roadmap);
      setRoadmapMeta({ created_at: data.created_at, weak_topics_used: data.weak_topics_used || [] });
    } catch (err) {
      setRoadmapError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">🧭 {t('careerGuides')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('careerGuidesSubtitle')}</p>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => { setTab('explore'); setSelectedGuide(null); }}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${tab === 'explore' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {t('exploreGuides')}
          </button>
          <button
            type="button"
            onClick={() => setTab('roadmap')}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${tab === 'roadmap' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            ✨ {t('aiCareerRoadmap')}
          </button>
        </div>
      </div>

      {tab === 'explore' && selectedGuide && (
        <article className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="btn btn-secondary" onClick={() => setSelectedGuide(null)}>
              ← {t('backToGuides')}
            </button>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={savedIds.includes(selectedGuide.id) ? 'btn btn-success' : 'btn btn-secondary'}
                onClick={() => toggleSave(selectedGuide.id)}
              >
                {savedIds.includes(selectedGuide.id) ? `★ ${t('savedGuide')}` : `☆ ${t('saveGuide')}`}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => startRoadmapFor(selectedGuide)}>
                ✨ {t('buildMyRoadmap')}
              </button>
            </div>
          </div>

          <section className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="text-4xl" aria-hidden="true">{selectedGuide.icon}</span>
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">{selectedGuide.title}</h2>
                  <p className="mt-1 text-slate-600">{selectedGuide.tagline}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  {streamLabel(selectedGuide.stream)}
                </span>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${DEMAND_STYLE[selectedGuide.demand] || 'bg-slate-100 text-slate-700'}`}>
                  {t('demand')}: {selectedGuide.demand}
                </span>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{selectedGuide.overview}</p>
            <div className="flex flex-wrap gap-2">
              {(selectedGuide.stages || []).map((st) => (
                <span key={st} className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                  {stageLabel(st)}
                </span>
              ))}
            </div>
          </section>

          <section className="card space-y-4">
            <h3 className="text-lg font-bold">🗺️ {t('careerPathway')}</h3>
            <ol className="space-y-3">
              {(selectedGuide.roadmap_steps || []).map((step, i) => (
                <li key={step.phase} className="flex gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{step.phase}</p>
                    <p className="mt-0.5 text-sm text-slate-600">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="card space-y-3">
              <h3 className="font-bold">📚 {t('keySubjects')}</h3>
              <div className="flex flex-wrap gap-2">
                {(selectedGuide.key_subjects || []).map((item) => (
                  <span key={item} className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm text-slate-700">{item}</span>
                ))}
              </div>
              <h3 className="pt-2 font-bold">🛠️ {t('coreSkills')}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                {(selectedGuide.core_skills || []).map((skill) => <li key={skill}>{skill}</li>)}
              </ul>
            </section>

            <section className="card space-y-3">
              <h3 className="font-bold">📝 {t('entranceExams')}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                {(selectedGuide.entrance_exams || []).map((exam) => <li key={exam}>{exam}</li>)}
              </ul>
              <h3 className="pt-2 font-bold">🎓 {t('recommendedDegrees')}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                {(selectedGuide.degrees || []).map((deg) => <li key={deg}>{deg}</li>)}
              </ul>
            </section>

            <section className="card space-y-3">
              <h3 className="font-bold">💼 {t('careerRoles')}</h3>
              <div className="flex flex-wrap gap-2">
                {(selectedGuide.roles || []).map((role) => (
                  <span key={role} className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800">{role}</span>
                ))}
              </div>
            </section>

            <section className="card space-y-3">
              <h3 className="font-bold">💡 {t('projectIdeas')}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                {(selectedGuide.project_ideas || []).map((idea) => <li key={idea}>{idea}</li>)}
              </ul>
            </section>
          </div>

          <section className="card bg-indigo-50 ring-indigo-200">
            <h3 className="font-bold text-indigo-950">{t('nextStepsWithEduConnect')}</h3>
            <p className="mt-1 text-sm text-indigo-900">
              {selectedGuide.suggested_quiz_topic
                ? `${t('suggestedFocus')}: ${selectedGuide.suggested_subject} — ${selectedGuide.suggested_quiz_topic}`
                : t('careerToolsHint')}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/student/quiz" className="btn btn-primary">📝 {t('practiceQuiz')}</Link>
              <Link to="/student/planner" className="btn btn-secondary">📅 {t('planExamPrep')}</Link>
              <Link to="/student/doubts" className="btn btn-secondary">🤖 {t('askDoubt')}</Link>
            </div>
          </section>
        </article>
      )}

      {tab === 'explore' && !selectedGuide && (
        <div className="space-y-4">
          <div className="card space-y-4">
            <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
              <div>
                <label htmlFor="career-search" className="label">{t('searchCareers')}</label>
                <input
                  id="career-search"
                  className="input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('searchCareersPlaceholder')}
                />
              </div>
              <div>
                <label htmlFor="career-stage" className="label">{t('educationStage')}</label>
                <select id="career-stage" className="input" value={stage} onChange={(e) => setStage(e.target.value)}>
                  <option value="all">{t('allStages')}</option>
                  {stages.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setSavedOnly((v) => !v)}
                  className={`btn w-full md:w-auto ${savedOnly ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {savedOnly ? `★ ${t('savedOnly')} (${savedIds.length})` : `☆ ${t('savedOnly')} (${savedIds.length})`}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStream('all')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${stream === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {t('allStreams')}
              </button>
              {streams.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStream(st.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${stream === st.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <ErrorBox message={guideError} onRetry={loadGuides} />
          {loadingGuides && <Spinner />}

          {!loadingGuides && !guideError && visibleGuides.length === 0 && (
            <div className="card py-10 text-center text-sm text-slate-500">
              {t('noCareerGuidesMatch')}
            </div>
          )}

          {!loadingGuides && visibleGuides.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleGuides.map((g) => {
                const isSaved = savedIds.includes(g.id);
                return (
                  <div key={g.id} className="card flex h-full flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-3xl" aria-hidden="true">{g.icon}</span>
                        <button
                          type="button"
                          onClick={() => toggleSave(g.id)}
                          aria-label={isSaved ? t('removeSavedGuide') : t('saveGuide')}
                          className={`rounded-lg px-2 py-1 text-sm font-semibold ${isSaved ? 'bg-amber-50 text-amber-600' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'}`}
                        >
                          {isSaved ? '★' : '☆'}
                        </button>
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">{g.title}</h2>
                        <p className="mt-1 text-sm text-slate-600">{g.tagline}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {streamLabel(g.stream)}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${DEMAND_STYLE[g.demand] || 'bg-slate-100 text-slate-700'}`}>
                          {g.demand}
                        </span>
                      </div>
                      {g.entrance_exams?.length > 0 && (
                        <p className="text-xs text-slate-500">
                          <b>{t('entranceExams')}:</b> {g.entrance_exams.slice(0, 2).join(' · ')}
                        </p>
                      )}
                    </div>
                    <button type="button" className="btn btn-secondary w-full" onClick={() => setSelectedGuide(g)}>
                      {t('viewGuide')} →
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'roadmap' && (
        <div className="space-y-6">
          <form onSubmit={submitRoadmap} className="card max-w-3xl space-y-4">
            <div>
              <h2 className="text-lg font-bold">✨ {t('aiCareerRoadmap')}</h2>
              <p className="mt-1 text-sm text-slate-600">{t('careerRoadmapHint')}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="roadmap-stage" className="label">{t('educationStage')}</label>
                <select
                  id="roadmap-stage"
                  className="input"
                  value={form.currentStage}
                  onChange={(e) => setForm({ ...form, currentStage: e.target.value })}
                >
                  {(stages.length ? stages : [
                    { id: 'after_10', label: 'After 10th' },
                    { id: 'after_12', label: 'After 12th' },
                    { id: 'undergraduate', label: 'Undergraduate' },
                    { id: 'postgraduate', label: 'Postgraduate' },
                  ]).map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="roadmap-stream" className="label">{t('currentStreamSubjects')}</label>
                <input
                  id="roadmap-stream"
                  className="input"
                  value={form.stream}
                  onChange={(e) => setForm({ ...form, stream: e.target.value })}
                  placeholder={t('streamPlaceholder')}
                />
              </div>
            </div>
            <div>
              <label htmlFor="roadmap-interests" className="label">{t('yourInterests')}</label>
              <textarea
                id="roadmap-interests"
                rows={2}
                className="input"
                value={form.interests}
                onChange={(e) => setForm({ ...form, interests: e.target.value })}
                placeholder={t('interestsPlaceholder')}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="roadmap-strengths" className="label">{t('yourStrengths')}</label>
                <input
                  id="roadmap-strengths"
                  className="input"
                  value={form.strengths}
                  onChange={(e) => setForm({ ...form, strengths: e.target.value })}
                  placeholder={t('strengthsPlaceholder')}
                />
              </div>
              <div>
                <label htmlFor="roadmap-target" className="label">{t('targetCareerOptional')}</label>
                <input
                  id="roadmap-target"
                  className="input"
                  list="career-guide-titles"
                  value={form.targetCareer}
                  onChange={(e) => setForm({ ...form, targetCareer: e.target.value })}
                  placeholder={t('targetCareerPlaceholder')}
                />
                <datalist id="career-guide-titles">
                  {guides.map((g) => <option key={g.id} value={g.title} />)}
                </datalist>
              </div>
            </div>
            <ErrorBox message={roadmapError} />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={generating || !form.stream.trim() || !form.interests.trim()}
            >
              {generating ? t('loading') : t('generateRoadmap')}
            </button>
          </form>

          {roadmap && (
            <div className="space-y-4">
              <div className="card space-y-2 bg-indigo-50 ring-indigo-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-indigo-950">
                    {roadmap.target_career ? `${t('roadmapFor')}: ${roadmap.target_career}` : t('yourCareerRoadmap')}
                  </h3>
                  {roadmapMeta?.created_at && (
                    <span className="text-xs text-indigo-700">
                      {new Date(roadmapMeta.created_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-indigo-900">{roadmap.summary}</p>
                {roadmapMeta?.weak_topics_used?.length > 0 && (
                  <p className="text-xs text-indigo-800">
                    <b>{t('weakTopicsIncluded')}:</b> {roadmapMeta.weak_topics_used.join(', ')}
                  </p>
                )}
              </div>

              {roadmap.matches?.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-lg font-bold">🎯 {t('recommendedMatches')}</h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {roadmap.matches.map((m, i) => (
                      <div key={i} className="card space-y-1.5">
                        <p className="font-bold text-slate-900">{m.title}</p>
                        {m.fit_reason && <p className="text-sm text-slate-600">{m.fit_reason}</p>}
                        {m.first_step && <p className="text-xs font-medium text-indigo-700">→ {m.first_step}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h3 className="text-lg font-bold">🗺️ {t('actionTimeline')}</h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {roadmap.phases.map((p, i) => (
                    <div key={i} className="card space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                          {i + 1}
                        </span>
                        <h4 className="font-bold text-slate-900">{p.phase}</h4>
                      </div>
                      {p.goal && <p className="text-sm font-medium text-slate-700">{p.goal}</p>}
                      {p.actions?.length > 0 && (
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
                          {p.actions.map((a, j) => <li key={j}>{a}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid gap-4 md:grid-cols-3">
                {roadmap.skills_to_build?.length > 0 && (
                  <div className="card space-y-2">
                    <h4 className="font-bold">🛠️ {t('skillsToBuild')}</h4>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {roadmap.skills_to_build.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {roadmap.exams_and_degrees?.length > 0 && (
                  <div className="card space-y-2">
                    <h4 className="font-bold">🎓 {t('examsAndDegrees')}</h4>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {roadmap.exams_and_degrees.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                )}
                {roadmap.tips?.length > 0 && (
                  <div className="card space-y-2">
                    <h4 className="font-bold">💡 {t('tips')}</h4>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {roadmap.tips.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
