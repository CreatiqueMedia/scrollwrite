/**
 * Web-only distribution (NEXT_PUBLIC_WEB_ONLY=1, set for the hosted site): no desktop app is offered, and a visitor
 * without a local ScrollWrite server goes straight into the browser studio.
 */
export const WEB_ONLY = process.env.NEXT_PUBLIC_WEB_ONLY === '1';

/** Where "Get the desktop app" points, or null when no desktop app is offered. Set NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL at build time to change it. */
export const DESKTOP_DOWNLOAD_URL: string | null = WEB_ONLY
  ? null
  : process.env.NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL || 'https://theawakenedhybrid.com/scrollwrite#download';

/** The bridge the desktop app's preload script exposes (desktop/preload.cjs). Absent in a browser. */
export type DesktopBridge = {
  isDesktop: true;
  platform: string;
  setupComplete: () => Promise<void>;
  checkForUpdates: () => Promise<void>;
};

export function desktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { scrollwriteDesktop?: DesktopBridge };
  return w.scrollwriteDesktop?.isDesktop ? w.scrollwriteDesktop : null;
}
