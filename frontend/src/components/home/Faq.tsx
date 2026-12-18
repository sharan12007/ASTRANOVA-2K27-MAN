import { Fragment } from 'react';
import { FAQS } from '@/content/faq';

/** Help screen: FAQ accordion (the faq engine animates open/close). */
export function Faq() {
  return (
    <section className="sec" id="faq" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div>
          <div className="kicker">HELP SCREEN</div>
          <h2 className="h2" data-fx="words">
            Frequently asked <em>questions</em>
          </h2>
        </div>
        <div className="faq" data-fx="rows">
          {FAQS.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>
                {f.a.map((line, i) => (
                  <Fragment key={i}>
                    {i > 0 && <br />}
                    {line}
                  </Fragment>
                ))}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
