import { lookup } from "node:dns/promises";

const PRIVATE_IPV4_RE =
  /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

const PRIVATE_IPV6_RE =
  /^(::1?$|0{0,4}:0{0,4}:0{0,4}:0{0,4}:0{0,4}:0{0,4}:0{0,4}:0{0,3}[01]$|(fc|fd)[0-9a-f]{2}:|fe[89ab][0-9a-f]:)/i;

function isPrivateIpv4NumberPair(highHex: string, lowHex: string): boolean {
  const high = Number.parseInt(highHex, 16);
  const low = Number.parseInt(lowHex, 16);
  if (Number.isNaN(high) || Number.isNaN(low)) return true;
  const a = (high >> 8) & 0xff;
  const b = high & 0xff;
  const c = (low >> 8) & 0xff;
  const d = low & 0xff;
  return PRIVATE_IPV4_RE.test(`${a}.${b}.${c}.${d}`);
}

/**
 * Checks whether a parsed URL targets localhost, local domains, or private/link-local IPv4/IPv6 ranges (SSRF guard).
 * Carefully anchors IPv6 prefixes with ":" so public domains like fda.gov or fdic.gov are never falsely blocked.
 */
export function isBlockedPrivateTarget(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (/^\d+$/.test(host)) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (PRIVATE_IPV4_RE.test(host) || PRIVATE_IPV6_RE.test(host)) {
    return true;
  }
  // Block IPv4-mapped IPv6 addresses targeting private IPv4 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (host.startsWith("::ffff:")) {
    const rest = host.slice("::ffff:".length);
    if (PRIVATE_IPV4_RE.test(rest)) return true;
    const hexPair = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexPair?.[1] && hexPair?.[2]) {
      return isPrivateIpv4NumberPair(hexPair[1], hexPair[2]);
    }
    return true;
  }
  return false;
}

/**
 * Validates that a URL is public http/https and not pointing at private/local infrastructure.
 */
export function parsePublicHttpUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Solo se permiten URLs http/https");
  }
  if (isBlockedPrivateTarget(parsed)) {
    throw new Error("Host local o IP privada bloqueada por seguridad (SSRF)");
  }
  return parsed;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export const MAX_PUBLIC_BODY_BYTES = 1_000_000;

export type DnsLookup = (hostname: string) => Promise<Array<{ address: string }>>;

function isIpLiteral(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/**
 * Resolves a hostname and rejects answers that point at private or local addresses.
 * IP literals are already checked by parsePublicHttpUrl.
 */
export async function assertPublicDns(url: URL, lookupFn: DnsLookup = (host) => lookup(host, { all: true })): Promise<void> {
  if (isIpLiteral(url.hostname)) return;
  let records: Array<{ address: string }>;
  try {
    records = await lookupFn(url.hostname);
  } catch (err) {
    throw new Error(
      `No se pudo resolver DNS de ${url.hostname}: ${err instanceof Error ? err.message : "error"}`
    );
  }
  if (records.length === 0) {
    throw new Error(`DNS sin direcciones para ${url.hostname}`);
  }
  for (const record of records) {
    const literal = record.address.includes(":")
      ? `http://[${record.address}]/`
      : `http://${record.address}/`;
    if (isBlockedPrivateTarget(new URL(literal))) {
      throw new Error("DNS resolvió a una IP privada o local (SSRF)");
    }
  }
}

export async function readCappedBody(res: Response, maxBytes = MAX_PUBLIC_BODY_BYTES): Promise<string> {
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error(`Respuesta pública mayor a ${maxBytes} bytes`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > maxBytes) {
    throw new Error(`Respuesta pública mayor a ${maxBytes} bytes`);
  }
  return buf.toString("utf8");
}

/**
 * Fetches a public HTTP(S) URL using manual redirect handling so every redirect hop
 * is re-validated by parsePublicHttpUrl against SSRF pivots to localhost or private IPs.
 * Real fetches also resolve DNS. A caller-supplied fetch skips DNS so tests can mock the network.
 */
export async function safeFetchPublicUrl(
  rawUrl: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
  maxRedirects = 3,
  lookupFn?: DnsLookup
): Promise<Response> {
  const checkDns = lookupFn !== undefined || fetchFn === fetch;
  let currentUrl = parsePublicHttpUrl(rawUrl).toString();
  if (checkDns) {
    await assertPublicDns(new URL(currentUrl), lookupFn);
  }
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const res = await fetchFn(currentUrl, {
      ...init,
      redirect: "manual",
    });
    if (!REDIRECT_STATUSES.has(res.status)) {
      return res;
    }
    const location = res.headers.get("location");
    if (!location) {
      return res;
    }
    if (hop >= maxRedirects) {
      throw new Error(`Demasiadas redirecciones HTTP (>${maxRedirects}) para ${currentUrl}`);
    }
    const resolved = new URL(location, currentUrl).toString();
    currentUrl = parsePublicHttpUrl(resolved).toString();
    if (checkDns) {
      await assertPublicDns(new URL(currentUrl), lookupFn);
    }
  }
  throw new Error(`Demasiadas redirecciones HTTP para ${rawUrl}`);
}
