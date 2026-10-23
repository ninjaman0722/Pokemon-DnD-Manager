/** The campaign a route belongs to: `?campaignId=`, or the room id of /dm/battle, /dm/setup and /trainer pages. */
export function campaignIdFromLocation(pathname: string, search: string): string {
  const fromQuery = new URLSearchParams(search).get('campaignId');
  if (fromQuery) return fromQuery;
  const m = pathname.match(/^\/(?:dm\/(?:battle|setup)|trainer)\/([^/]+)\/?$/);
  return m && m[1] !== 'manager' ? decodeURIComponent(m[1]) : '';
}
