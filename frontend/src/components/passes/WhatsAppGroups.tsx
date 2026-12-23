import { groupsFor, type Group } from '@/content/passes';
import '@/styles/whatsapp-popup.css';

/** One row per group: its name, and a JOIN button beside it. */
export function GroupRows({ groups, onJoin }: { groups: Group[]; onJoin?: (g: Group) => void }) {
  return (
    <ul className="wagroups">
      {groups.map((g) => (
        <li key={g.label}>
          <span>{g.label}</span>
          <a
            className="pbtn mint"
            href={g.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={'Join the ' + g.label + ' WhatsApp group'}
            onClick={onJoin && (() => onJoin(g))}
          >
            JOIN
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The WhatsApp groups of the given passes (by pass id). */
export function WhatsAppGroups({ passIds, title = 'JOIN YOUR WHATSAPP GROUP', text }: { passIds: (string | null | undefined)[]; title?: string; text?: string }) {
  const groups = groupsFor(passIds);
  if (!groups.length) return null;
  return (
    <div className="wa-list">
      <b>{groups.length > 1 ? title.replace(/GROUP$/, 'GROUPS') : title}</b>
      {text && <p>{text}</p>}
      <GroupRows groups={groups} />
    </div>
  );
}
