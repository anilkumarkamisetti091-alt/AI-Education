// Tiny safe renderer for AI answers: **bold** and line breaks. No HTML injection (no dangerouslySetInnerHTML).
function inline(line) {
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part
  );
}

export default function Markdown({ text }) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  return (
    <div className="space-y-2 leading-relaxed">
      {lines.map((l, i) => {
        const bullet = /^[-*]\s+/.test(l);
        return <p key={i} className={bullet ? 'pl-4 before:mr-2 before:content-["•"]' : ''}>{inline(bullet ? l.replace(/^[-*]\s+/, '') : l)}</p>;
      })}
    </div>
  );
}
