import proxyAddr from '@fastify/proxy-addr';

/**
 * Which proxies in front of the API are trusted to report the client's address in
 * X-Forwarded-For. Each entry is an address, a CIDR range, one of proxy-addr's named ranges
 * (`loopback`, `linklocal`, `uniquelocal`), or `unix` for a proxy that connects over a Unix
 * socket (only local processes can). The client is the first address, reading the header
 * from the right, that is not a trusted proxy. Empty = trust none: every request behind a
 * proxy then shares the proxy's address and one rate-limit bucket.
 */
export type ProxyTrust = false | ((addr: string | undefined, hop: number) => boolean);

export function parseProxyTrust(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
}

/** Throws on an entry proxy-addr cannot read, so a typo fails at startup. */
export function proxyTrust(entries: string[]): ProxyTrust {
  if (entries.length === 0) return false;
  const unix = entries.includes('unix');
  const ranges = entries.filter((e) => e !== 'unix');
  const inRange = ranges.length > 0 ? proxyAddr.compile(ranges) : () => false;
  // A Unix-socket peer has no address. It can only be the first hop (the socket itself).
  return (addr, hop) => (addr === undefined ? unix && hop === 0 : inRange(addr, hop));
}
