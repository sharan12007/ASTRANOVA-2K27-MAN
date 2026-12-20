import { COMMITTEE, crewTiers } from '@/content/committee';

/** The committee as tiers of ID-card slots. Each `.lan` box gets a 3D lanyard from the committee engine. */
export function CrewTree() {
  return (
    <div className="crew-tree" id="crewGrid">
      {crewTiers().map((t) => (
        <section className="tier" aria-label={t.title} key={t.title}>
          <h2 className="sr-only">{t.title}</h2>
          <div className="tier-groups">
            {t.groups.map((g) => (
              <div className="crew-group" key={g.label}>

                <div className="group-cards">
                  {g.ids.map((i) => {
                    const m = COMMITTEE[i];
                    return (
                      <div
                        className="lan"
                        data-i={i}
                        role="img"
                        tabIndex={0}
                        key={i}
                        aria-label={`${m.role} ID card. Name ${m.name}, ${m.year}. Press Enter to flip.`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
