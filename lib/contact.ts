import pkg from '../package.json';

/** Who makes ScrollWrite and how to reach them. info@ is a shared mailbox that forwards to the owner's inbox. */
export const COMPANY = 'CreatiqueMedia LLC';
export const CONTACT_EMAIL = 'info@creatiquemedia.com';
export const COMPANY_SITE = 'https://creatiquemedia.com';
export const MORE_APPS_URL = 'https://theawakenedhybrid.com/apps/';
export const APP_VERSION: string = pkg.version;

export function mailto(subject: string, body = ''): string {
  const q = new URLSearchParams({ subject });
  if (body) q.set('body', body);
  // URLSearchParams writes spaces as "+", which mail apps show literally; mailto wants %20
  return `mailto:${CONTACT_EMAIL}?${q.toString().replace(/\+/g, '%20')}`;
}
