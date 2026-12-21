import { GA_ID, GA_ON } from '@/lib/analytics';

/**
 * Google Analytics 4 (only when NEXT_PUBLIC_GA_ID is set at build time; otherwise this renders nothing).
 *
 * - gtag.js loads after the page has finished loading, so it never slows the first paint.
 * - Page views are sent by this script (not GA's automatic one) with a cleaned address: only
 *   step, go, pass and utm_* are kept, so team ids and invite codes never reach Google. In GA, turn
 *   OFF Enhanced measurement > Page views > "Page changes based on browser history events".
 * - One click listener covers every link and button. The event name comes from data-track when an
 *   element has it, otherwise from what the element is (see the rules below).
 * - On signed-in pages (team, register, profile, staff…) button text can hold people's names, so
 *   only a data-track-label is sent there as the label, never the text on the button.
 */
function script(id: string): string {
  return `(function(){
var ID=${JSON.stringify(id)},w=window,d=document;
w.dataLayer=w.dataLayer||[];function g(){w.dataLayer.push(arguments)}w.gtag=w.gtag||g;
var KEEP=/^(step|go|pass|utm_source|utm_medium|utm_campaign|utm_term|utm_content|gclid)$/;
function clean(href){try{var u=new URL(href,location.href);if(u.origin!==location.origin)return u.origin+u.pathname;var q=[];u.searchParams.forEach(function(v,k){if(KEEP.test(k))q.push(encodeURIComponent(k)+'='+encodeURIComponent(v))});return u.origin+u.pathname+(q.length?'?'+q.join('&'):'')}catch(e){return ''}}
var PRIV=/^\\/(team|register|join|profile|admin|scanner|results|ticket)(\\.html)?\\/?$/;
var last='';
function pv(){var loc=clean(location.href);if(loc===last)return;var ref=last||clean(d.referrer||'');last=loc;gtag('set',{page_location:loc,page_referrer:ref});gtag('event','page_view',{page_location:loc,page_referrer:ref,page_title:d.title})}
gtag('js',new Date());
gtag('config',ID,{send_page_view:false,page_location:clean(location.href),page_referrer:clean(d.referrer||'')});
pv();
['pushState','replaceState'].forEach(function(m){var o=history[m];history[m]=function(){var r=o.apply(this,arguments);setTimeout(pv,0);return r}});
w.addEventListener('popstate',function(){setTimeout(pv,0)});
function load(){var s=d.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(ID);d.head.appendChild(s)}
if(d.readyState==='complete')setTimeout(load,0);else w.addEventListener('load',function(){setTimeout(load,0)});
function txt(s){return (s||'').replace(/\\s+/g,' ').trim().slice(0,100)}
function section(el){var t=el.closest('[data-track-section]');if(t)return t.getAttribute('data-track-section');if(el.closest('nav,.burger'))return 'nav';if(el.closest('footer'))return 'footer';if(el.closest('dialog,[role=dialog]'))return 'dialog';var s=el.closest('section[id],main[id],[id].step,[id]');if(s&&s.id)return s.id;if(el.closest('header'))return 'header';return 'page'}
d.addEventListener('click',function(e){try{
var el=e.target&&e.target.closest&&e.target.closest('a,button,[role=button],[data-track],[data-evd],summary,input[type=submit],input[type=button]');
if(!el||el.hidden||el.getAttribute('aria-hidden')==='true')return;
var href=el.tagName==='A'?(el.getAttribute('href')||''):'',abs='';
try{abs=href?new URL(href,location.href).href:''}catch(x){}
var label=txt(el.getAttribute('data-track-label')||el.getAttribute('aria-label')||el.innerText||el.textContent||el.value||el.title||el.id);
var L=label.replace(/^[^A-Za-z0-9]+/,''),name=el.getAttribute('data-track'),priv=PRIV.test(location.pathname),p={click_label:el.getAttribute('data-track-label')||(priv?'':label)||undefined,click_section:section(el),click_page:location.pathname};
if(!name){
if(el.classList.contains('card-reg')){name='event_register_click';p.event_title=el.getAttribute('data-reg')||''}
else if(el.hasAttribute('data-evd')){name='event_details_open';p.event_id=el.getAttribute('data-evd')||'';p.click_label=p.event_id}
else if(el.classList.contains('pc__contact')){name='sponsor_contact_click'}
else if(el.closest('.spon-fold')){name='become_sponsor_click'}
else if(/^mailto:/i.test(href)||/mail\\.google\\.com/.test(abs)){name='email_click'}
else if(/^tel:/i.test(href)){name='phone_click'}
else if(/wa\\.me|whatsapp\\.com/i.test(abs)){name='whatsapp_click'}
else if(/^REGISTER\\b/i.test(L)||/^\\/(register|join)\\b/.test(href)){name='register_click'}
else if(/^PAY\\b/i.test(L)){name='pay_click'}
else if(abs&&abs.indexOf(location.origin)!==0&&/^https?:/.test(abs)){name='outbound_click'}
else if(el.tagName==='A'){name=el.closest('nav,.burger')?'nav_click':'link_click'}
else{name='button_click'}}
if(/^mailto:|^tel:/i.test(href))p.link_url=href.split('?')[0];else if(abs)p.link_url=clean(abs);
gtag('event',name,p)}catch(x){}},true);
})();`;
}

export function Analytics() {
  if (!GA_ON) return null;
  return <script dangerouslySetInnerHTML={{ __html: script(GA_ID) }} />;
}
