const STATUS_STYLES = {
  passed_precheck: {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    label: 'Pre-check passed',
  },
  mismatch: {
    badge: 'bg-red-100 text-red-800 border-red-200',
    label: 'Mismatch detected',
  },
  needs_manual_review: {
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    label: 'Manual review required',
  },
};

function checkBadge(value) {
  if (value === true || value === 'match') return { cls: 'bg-emerald-100 text-emerald-800', text: 'Match' };
  if (value === 'partial') return { cls: 'bg-amber-100 text-amber-800', text: 'Partial match' };
  if (value === false || value === 'mismatch') return { cls: 'bg-red-100 text-red-800', text: 'Mismatch' };
  if (value === 'unassigned') return { cls: 'bg-amber-50 text-amber-800', text: 'College not assigned' };
  if (value === 'pending_ocr') return { cls: 'bg-slate-100 text-slate-700', text: 'OCR not active' };
  if (value === 'not_listed') return { cls: 'bg-slate-100 text-slate-700', text: 'Not listed on card' };
  if (value === 'error') return { cls: 'bg-red-50 text-red-700', text: 'Scan error' };
  return { cls: 'bg-slate-100 text-slate-700', text: 'Unknown' };
}

export default function IdScanReport({ report }) {
  if (!report) return null;
  const style = STATUS_STYLES[report.status] || STATUS_STYLES.needs_manual_review;
  const checks = report.checks || {};
  const extracted = report.extracted;

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-800">ID Card Scan Report</span>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}>
          {style.label}
        </span>
      </div>

      {report.summary && <p className="text-slate-700">{report.summary}</p>}

      {report.image_info && (
        <p className="text-xs text-slate-500">
          File: {report.image_info.mime} · {Math.round((report.image_info.bytes || 0) / 1024)} KB · Scan mode: {report.mode}
          {extracted?.confidence != null ? ` · Confidence: ${extracted.confidence}%` : ''}
        </p>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {[
          ['Valid ID card', checks.is_id_card],
          ['Admin / leadership role', checks.admin_role_detected],
          ['Name matches account', checks.name_match],
          ['College matches domain', checks.college_match],
          ['Email matches account', checks.email_match],
        ].map(([label, value]) => {
          const badge = checkBadge(value);
          return (
            <div key={label} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 border border-slate-200">
              <span className="text-xs text-slate-600">{label}</span>
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${badge.cls}`}>{badge.text}</span>
            </div>
          );
        })}
      </div>

      {extracted && (
        <div className="space-y-1.5 rounded border border-slate-200 bg-white p-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Extracted Card Details</p>
          <dl className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
            <div><dt className="text-slate-500">Full name</dt><dd className="font-medium text-slate-800">{extracted.full_name || '—'}</dd></div>
            <div><dt className="text-slate-500">Institution</dt><dd className="font-medium text-slate-800">{extracted.institution_name || '—'}</dd></div>
            <div><dt className="text-slate-500">Role / designation</dt><dd className="font-medium text-slate-800">{extracted.role_title || '—'}</dd></div>
            <div><dt className="text-slate-500">ID number</dt><dd className="font-medium text-slate-800">{extracted.id_number || '—'}</dd></div>
            <div><dt className="text-slate-500">Department</dt><dd className="font-medium text-slate-800">{extracted.department || '—'}</dd></div>
            <div><dt className="text-slate-500">Email on card</dt><dd className="font-medium text-slate-800">{extracted.email_on_card || '—'}</dd></div>
            <div><dt className="text-slate-500">Valid until</dt><dd className="font-medium text-slate-800">{extracted.valid_until || '—'}</dd></div>
          </dl>
          {extracted.raw_text && (
            <details className="pt-1">
              <summary className="cursor-pointer text-xs font-medium text-indigo-700">View full scanned text</summary>
              <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-700">
                {extracted.raw_text}
              </pre>
            </details>
          )}
        </div>
      )}

      {report.warnings?.length > 0 && (
        <ul className="list-disc space-y-1 rounded border border-amber-200 bg-amber-50 p-2.5 pl-6 text-xs text-amber-900">
          {report.warnings.map((warning, idx) => <li key={idx}>{warning}</li>)}
        </ul>
      )}
    </div>
  );
}
