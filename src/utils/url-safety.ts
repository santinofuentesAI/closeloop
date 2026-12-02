const PRIVATE_OR_LOCAL_IP_RE =
  /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80:)/i;

/**
 * Checks whether a parsed URL targets localhost, local domains, or private/link-local IP ranges (SSRF guard).
 */
export function isBlockedPrivateTarget(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  return PRIVATE_OR_LOCAL_IP_RE.test(host);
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
