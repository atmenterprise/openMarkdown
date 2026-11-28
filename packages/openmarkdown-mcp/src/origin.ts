/**
 * Who may connect to the local bridge.
 *
 * Browsers always send `Origin` on a WebSocket handshake and page scripts cannot change it, so an
 * allow-list stops arbitrary websites from driving the editor or reading documents. A handshake
 * without `Origin` cannot come from a web page; it is accepted only from another bridge process
 * that identifies itself as a relay.
 */

const defaultOrigins = [
  'https://openmarkdown.appsthatmatter.uk',
  // openmarkdown.appsthatmatter.uk redirects here, so this is the origin the app actually runs on.
  'https://atmenterprise.github.io',
];
const localDevOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;

export function allowedOrigins(extra = process.env.OPENMARKDOWN_ALLOWED_ORIGINS) {
  const custom = (extra ?? '').split(',').map(origin => origin.trim().replace(/\/+$/, '')).filter(Boolean);
  return [...defaultOrigins, ...custom];
}

export function isAllowedOrigin(origin: string | undefined, allowed = allowedOrigins()) {
  if (!origin) return false;
  return allowed.includes(origin) || localDevOrigin.test(origin);
}

/** Reject DNS-rebinding attempts: the Host header must name the loopback address and our port. */
export function isAllowedHost(host: string | undefined, port: number) {
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

export const relayRoleHeader = 'x-openmarkdown-role';
export const relayRole = 'relay';
