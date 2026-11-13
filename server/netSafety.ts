import net from 'net';

/**
 * True if an IP address (IPv4 or IPv6, including IPv4-mapped IPv6) is private,
 * loopback, link-local, multicast, documentation or otherwise reserved.
 * Anything that is not a parseable IP is treated as unsafe (fail closed).
 */
export function isPrivateAddress(ip: string): boolean {
  let addr = ip.toLowerCase().replace(/^\[|\]$/g, '');
  const mappedDotted = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedDotted) addr = mappedDotted[1];
  const mappedHex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    addr = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }

  if (net.isIPv4(addr)) {
    const [a, b] = addr.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }

  if (net.isIPv6(addr)) {
    const groups = addr.split(':');
    const first = parseInt(groups[0] || '0', 16);
    if (first === 0) return true;
    if ((first & 0xfe00) === 0xfc00) return true;
    if ((first & 0xffc0) === 0xfe80) return true;
    if ((first & 0xffc0) === 0xfec0) return true;
    if ((first & 0xff00) === 0xff00) return true;
    if (first === 0x2001 && groups[1]?.toLowerCase() === 'db8') return true;
    return false;
  }

  return true;
}
