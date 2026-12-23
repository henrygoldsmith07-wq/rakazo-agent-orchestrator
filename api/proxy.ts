/**
 * Same-origin Vercel proxy for a separately hosted Rakazo API.
 *
 * Rakazo's API and Graphile worker are intentionally long-lived services. Vercel hosts the
 * static web shell and forwards the authenticated RPC/auth traffic to that service, so browser
 * cookies stay same-origin without turning Vercel into an accidental open proxy.
 *
 * Vercel's standalone function router treats files in /api as stable function paths. The
 * rewrites in vercel.json send every supported nested API path to this stable function and carry
 * the original path in __rakazo_path.
 */

const PROXY_PREFIX = "/api/__proxy";
const PROXY_PATH_QUERY = "__rakazo_path";
const HOP_BY_HOP_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

export const config = {
  maxDuration: 300,
};

export default {
  async fetch(request: Request): Promise<Response> {
    const incoming = new URL(request.url);
    const resolved = resolveRequestTarget(incoming);
    if (!resolved || !isAllowedPath(resolved.path)) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    const { path, search } = resolved;

    const origin = resolveApiOrigin();
    if (!origin) {
      return Response.json(
        {
          error:
            "RAKAZO_API_ORIGIN is not configured. Set it to the HTTPS origin of the Rakazo API service.",
        },
        { status: 503 },
      );
    }

    let target: URL;
    try {
      target = new URL(`${origin.pathname.replace(/\/$/, "")}${path}${search}`, origin.origin);
    } catch {
      return Response.json({ error: "Invalid Rakazo API origin" }, { status: 500 });
    }
    if (target.origin === incoming.origin) {
      return Response.json(
        { error: "RAKAZO_API_ORIGIN must point to a separate API origin" },
        { status: 500 },
      );
    }

    const headers = new Headers(request.headers);
    for (const header of HOP_BY_HOP_HEADERS) headers.delete(header);
    headers.delete("host");
    headers.delete("content-length");
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", incoming.protocol.replace(":", ""));

    const init = {
      method: request.method,
      headers,
      redirect: "manual" as const,
    } as RequestInit & { duplex?: "half" };
    if (request.body && request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
      // Node's fetch requires this opt-in when a streaming request body is forwarded.
      init.duplex = "half";
    }

    let response: Response;
    try {
      response = await fetch(target, init);
    } catch {
      return Response.json({ error: "Rakazo API is unavailable" }, { status: 502 });
    }

    const responseHeaders = new Headers(response.headers);
    for (const header of HOP_BY_HOP_HEADERS) responseHeaders.delete(header);
    responseHeaders.delete("content-length");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  },
};

function resolveApiOrigin(): URL | null {
  const raw = process.env.RAKAZO_API_ORIGIN?.trim();
  if (!raw) return null;
  try {
    const origin = new URL(raw);
    if (origin.protocol !== "https:" && origin.protocol !== "http:") return null;
    if (origin.username || origin.password || origin.search || origin.hash) return null;
    origin.pathname = origin.pathname.replace(/\/+$/, "") || "/";
    return origin;
  } catch {
    return null;
  }
}

function resolveRequestTarget(incoming: URL): { path: string; search: string } | null {
  const rewrittenPath = incoming.searchParams.get(PROXY_PATH_QUERY);
  if (rewrittenPath !== null) {
    const path = normalizePath(rewrittenPath);
    if (!path) return null;
    const query = new URLSearchParams(incoming.searchParams);
    query.delete(PROXY_PATH_QUERY);
    const serialized = query.toString();
    return { path, search: serialized ? `?${serialized}` : "" };
  }

  const path = normalizePath(stripProxyPrefix(incoming.pathname));
  if (!path) return null;
  return { path, search: incoming.search };
}

function normalizePath(pathname: string): string | null {
  const trimmed = pathname.trim();
  if (!trimmed) return "/";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (withSlash.includes("\\") || withSlash.includes("\0")) return null;
  for (const segment of withSlash.split("/")) {
    const decoded = decodeSegment(segment);
    if (
      decoded === null ||
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes("\0")
    ) {
      return null;
    }
  }
  return withSlash;
}

function decodeSegment(segment: string): string | null {
  let decoded = segment;
  for (let round = 0; round < 4; round += 1) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return null;
    }
    if (next === decoded) return decoded;
    decoded = next;
  }
  return null;
}

function stripProxyPrefix(pathname: string): string {
  if (pathname === PROXY_PREFIX) return "/";
  if (pathname.startsWith(`${PROXY_PREFIX}/`)) return pathname.slice(PROXY_PREFIX.length);
  return pathname;
}

function isAllowedPath(pathname: string): boolean {
  return (
    pathname === "/health" ||
    pathname === "/rpc" ||
    pathname.startsWith("/rpc/") ||
    pathname === "/api/auth" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/voice" ||
    pathname.startsWith("/api/voice/") ||
    pathname === "/api/webhooks" ||
    pathname.startsWith("/api/webhooks/") ||
    pathname === "/api/v1/bots" ||
    pathname.startsWith("/api/v1/bots/") ||
    pathname === "/api/v1/phone/webhook" ||
    pathname.startsWith("/api/v1/phone/webhook/") ||
    pathname === "/api/v1/messaging/webhook" ||
    pathname.startsWith("/api/v1/messaging/webhook/")
  );
}
