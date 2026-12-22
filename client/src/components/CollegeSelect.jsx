import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

export default function CollegeSelect({
  id = 'college-select',
  label = 'College',
  emptyOptionLabel = 'Auto-detect from email',
  value,
  onChange,
}) {
  const [colleges, setColleges] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    api.colleges.list()
      .then((data) => {
        if (active) setColleges(data.colleges || []);
      })
      .catch(() => {
        if (active) setColleges([]);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => { active = false; };
  }, []);

  const selected = colleges.find((college) => college.id === value);

  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="input" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{emptyOptionLabel}</option>
        {colleges.map((college) => (
          <option key={college.id} value={college.id}>
            {college.name} ({college.email_domain})
          </option>
        ))}
      </select>
      {loaded && colleges.length === 0 && (
        <p className="mt-1 text-xs text-slate-500">
          No colleges configured yet. You can still continue; platform owners add colleges under Colleges.
        </p>
      )}
      {selected && (
        <p className="mt-1 text-xs text-slate-500">
          Official domain: @{selected.email_domain}
        </p>
      )}
    </div>
  );
}
