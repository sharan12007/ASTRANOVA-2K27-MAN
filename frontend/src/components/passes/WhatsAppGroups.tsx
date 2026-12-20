import { groupsFor } from '@/content/passes';
import '@/styles/tickets.css';

/** Buttons to join the WhatsApp groups of the given passes (by pass id). */
export function WhatsAppGroups({ passIds, title = 'JOIN YOUR WHATSAPP GROUP', text }: { passIds: (string | null | undefined)[]; title?: string; text?: string }) {
  const groups = groupsFor(passIds);
  if (!groups.length) return null;
  return (
    <div className="wa">
      <b>{groups.length > 1 ? title.replace(/GROUP$/, 'GROUPS') : title}</b>
      {text && <p>{text}</p>}
      <div className="wa-links">
        {groups.map((g) => (
          <a key={g.label} href={g.url} target="_blank" rel="noopener noreferrer">
            ◉ {g.label}
          </a>
        ))}
      </div>
    </div>
  );
}
