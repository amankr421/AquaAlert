const forwardedHeaders = [
  "accept", "authorization", "content-type", "origin",
  "access-control-request-method", "access-control-request-headers",
];

function problem(error, status) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.protocol !== "https:") return problem("HTTPS is required", 403);
    if (incoming.pathname !== "/healthz" && !incoming.pathname.startsWith("/api/")) {
      return problem("Route not found", 404);
    }
    if (!["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"].includes(request.method)) {
      return problem("Method not allowed", 405);
    }

    const headers = new Headers();
    for (const name of forwardedHeaders) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    headers.set("X-Forwarded-Proto", "https");
    const clientIp = request.headers.get("CF-Connecting-IP");
    if (clientIp) headers.set("X-Forwarded-For", clientIp);

    const origin = new URL("http://127.0.0.1");
    origin.pathname = incoming.pathname;
    origin.search = incoming.search;
    try {
      const response = await env.AQUAALERT_ORIGIN.fetch(origin.toString(), {
        method: request.method,
        headers,
        body: request.body,
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      });
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set("Cache-Control", "no-store");
      return new Response(response.body, { status: response.status, headers: responseHeaders });
    } catch {
      return problem("Origin unavailable", 503);
    }
  },
};
