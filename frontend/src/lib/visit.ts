/**
 * Loader rule: the boot animation plays when someone opens the site from a link or types the
 * address (a new visit) and when they refresh. It is skipped when they move around inside the
 * site (Home, logo, back button, any page link). Every page marks the tab as "inside the site"
 * in sessionStorage; the home page reads that mark (and the referrer as a fallback).
 */
import { PHONE_MAIL } from './mail';

/** Also wires email links for phones (see src/lib/mail.ts). */
export const MARK_VISIT = `try{sessionStorage.setItem('astra-in','1')}catch(e){}${PHONE_MAIL}`;

export const SKIP_LOADER = `try{var n=performance.getEntriesByType('navigation')[0],t=n?n.type:'navigate',r=document.referrer,inside=false;try{inside=sessionStorage.getItem('astra-in')==='1'}catch(e){}if(!inside&&r){var u=new URL(r);inside=u.origin===location.origin&&u.pathname!==location.pathname}if(t!=='reload'&&inside)document.documentElement.classList.add('booted')}catch(e){}${MARK_VISIT}`;
