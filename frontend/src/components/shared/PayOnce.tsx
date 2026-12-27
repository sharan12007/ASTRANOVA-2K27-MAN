import { PixelIcon } from '@/components/home/PixelIcon';
import '@/styles/pay-once.css';

/**
 * "Pay once, then choose your players": the fee is for the pass only; registering for its events is free
 * but has to be done. Shown at the top of the pass desk; the home page says the same in its FAQ.
 */
export function PayOnce() {
  return (
    <section className="po" aria-labelledby="po-title">
      <h3 className="po-title" id="po-title">
        Pay once. <em>Then pick who plays.</em>
      </h3>
      <ol className="po-steps">
        <li className="po-step pay">
          <PixelIcon name="coin" />
          <div>
            <span className="po-tag">STEP 1 · ONLY ONCE</span>
            <b>PAY FOR THE PASS</b>
            <p>The fee is only for the pass. No separate fee for any event in it.</p>
          </div>
        </li>
        <li className="po-step pick">
          <PixelIcon name="team" />
          <div>
            <span className="po-tag">STEP 2 · FREE, COMPULSORY</span>
            <b>CHOOSE YOUR PLAYERS</b>
            <p>Once your payment is approved, the captain registers on the team page: select each event and tick which teammates play.</p>
          </div>
        </li>
      </ol>
      <div className="po-foot">
        <p>
          <span aria-hidden="true">!</span>Paid, but not chosen your players? You are not in the event yet.
        </p>
      </div>
    </section>
  );
}
