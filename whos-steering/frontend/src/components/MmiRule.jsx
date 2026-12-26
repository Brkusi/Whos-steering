// Shows a rule from Admin. The first line of each part is its heading.
export default function MmiRule({ text = '' }) {
  return text.split(/\n\s*\n/).map(part => {
    const [first, ...rest] = part.trim().split('\n');
    return rest.length && text.includes('\n\n')
      ? <p key={part} style={{ margin: '14px 0 0' }}><strong>{first}</strong><br />{rest.join(' ')}</p>
      : <p key={part} style={{ margin: 0, whiteSpace: 'pre-line' }}>{part.trim()}</p>;
  });
}
