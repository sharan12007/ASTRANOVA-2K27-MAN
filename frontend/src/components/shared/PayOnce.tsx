import { PixelIcon } from '@/components/home/PixelIcon';
import '@/styles/pay-once.css';

/**
 * "Pay once, then choose your players": the fee is for the pass only; registering for its events is free
 * but has to be done. The full panel is on the pass desk; `slim` is the PASS step of the registration
 * (no STEP 1 / 2 there: that page numbers its own steps). The home page says the same in its FAQ. `solo`: worded for someone playing alone.
 */
export function PayOnce({ slim = false, solo = false }: { slim?: boolean; solo?: boolean }) {
  return (
    <section className={'po no-print' + (slim ? ' slim' : '')} aria-labelledby="po-title">
      <h3 className="po-title" id="po-title">
        Pay once. <em>{solo ? 'Then pick your events.' : 'Then pick who plays.'}</em>
      </h3>
      <ol className="po-steps">
        <li className="po-step pay">
          <PixelIcon name="coin" />
          <div>
            <span className="po-tag">{slim ? 'NOW · ONLY ONCE' : 'STEP 1 · ONLY ONCE'}</span>
            <b>PAY FOR THE PASS</b>
            <p>The fee is only for the pass. No separate fee for any event in it.</p>
          </div>
        </li>
        <li className="po-step pick">
          <PixelIcon name="team" />
          <div>
            <span className="po-tag">{slim ? 'AFTER APPROVAL · FREE, COMPULSORY' : 'STEP 2 · FREE, COMPULSORY'}</span>
            <b>{solo ? 'CHOOSE YOUR EVENTS' : 'CHOOSE YOUR PLAYERS'}</b>
            <p>
              {solo
                ? 'Once your payment is approved, register on the team page for each event you want to play.'
                : 'Once your payment is approved, the captain registers on the team page: select each event and tick which teammates play.'}
            </p>
          </div>
        </li>
      </ol>
      <div className="po-foot">
        <p>
          <span aria-hidden="true">!</span>
          {solo ? 'Paid, but not chosen your events?' : 'Paid, but not chosen your players?'} You are not in the event yet.
        </p>
      </div>
    </section>
  );
}

/** The same in two lines, for the PAY step. */
export function PayOnceNote({ solo = false }: { solo?: boolean }) {
  return (
    <div className="po-note no-print">
      <PixelIcon name="coin" />
      <p>
        <b>You pay only once, for the pass.</b> Its events have no extra fee. After approval,{' '}
        {solo ? 'choose your events' : 'choose who plays'}: free, but compulsory.
      </p>
    </div>
  );
}
