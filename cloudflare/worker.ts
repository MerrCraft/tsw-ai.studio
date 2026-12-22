interface AssetsBinding {
  fetch(input: Request | URL | string, init?: RequestInit): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  ORIGIN_URL?: string;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const DEFAULT_ORIGIN = "https://tsw-v2.cloud.run";

function getOriginBase(env: WorkerEnv): URL {
  const raw = (env.ORIGIN_URL || DEFAULT_ORIGIN).trim().replace(/\/+$/, "");
  return new URL(raw);
}

function isImmutableProxyAsset(pathname: string): boolean {
  return pathname.startsWith("/lib/core/") || pathname.startsWith("/files/");
}

function isOriginDynamicPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname.startsWith("/app/stream") ||
    pathname.startsWith("/wisp")
  );
}

function applyAssetHeaders(headers: Headers, pathname: string): void {
  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "same-origin");
  }
  if (!headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
  if (pathname.endsWith(".mjs") || pathname.endsWith(".js")) {
    headers.set("Content-Type", "application/javascript; charset=utf-8");
  } else if (pathname.endsWith(".wasm")) {
    headers.set("Content-Type", "application/wasm");
  }

  if (pathname === "/app/worker.js") {
    headers.set("Service-Worker-Allowed", "/");
    headers.set("Cache-Control", "public, max-age=300, s-maxage=3600");
  } else if (pathname === "/app/single-loader.js") {
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cross-Origin-Resource-Policy", "cross-origin");
    headers.set("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
  } else if (isImmutableProxyAsset(pathname)) {
    headers.set("Cache-Control", "public, max-age=604800, s-maxage=604800, immutable");
  } else if (pathname === "/" || pathname.endsWith(".html")) {
    headers.set("Cache-Control", "public, max-age=120, s-maxage=1800, stale-while-revalidate=86400");
  } else if (/\.(?:png|jpe?g|webp|ico|svg|woff2?|css|js|mjs|wasm|webmanifest)$/i.test(pathname)) {
    headers.set("Cache-Control", "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400");
  }
}

function rewriteSetCookieDomain(headers: Headers): void {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getSetCookie !== "function") return;
  const cookies = getSetCookie.call(headers);
  if (!cookies.length) return;
  headers.delete("set-cookie");
  for (const cookie of cookies) {
    headers.append("set-cookie", cookie.replace(/;\s*domain=[^;]+/gi, ""));
  }
}

async function proxyToOrigin(
  request: Request,
  url: URL,
  env: WorkerEnv,
  ctx: WorkerExecutionContext
): Promise<Response> {
  const originBase = getOriginBase(env);

  if (originBase.host === url.host) {
    return new Response("Worker ORIGIN_URL must point to the backend server, not the Worker itself.", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const targetUrl = new URL(url.pathname + url.search, originBase);
  const isUpgrade = (request.headers.get("upgrade") || "").toLowerCase() === "websocket";

  const canEdgeCache =
    !isUpgrade &&
    request.method === "GET" &&
    (isImmutableProxyAsset(url.pathname) || url.pathname === "/api/info");

  const edgeCache = (caches as unknown as { default?: Cache }).default;
  const cacheKey = new Request(targetUrl.toString(), { method: "GET" });

  if (canEdgeCache && edgeCache) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) return cached;
  }

  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.set("Host", originBase.host);
  forwardHeaders.set("X-Forwarded-Host", url.host);
  forwardHeaders.set("X-Forwarded-Proto", url.protocol.replace(":", ""));
  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) {
    forwardHeaders.set("X-Forwarded-For", clientIp);
  }

  if (isUpgrade) {
    return fetch(targetUrl.toString(), {
      method: request.method,
      headers: forwardHeaders,
    });
  }

  const init: RequestInit = {
    method: request.method,
    headers: forwardHeaders,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  const upstream = await fetch(targetUrl.toString(), init);
  const responseHeaders = new Headers(upstream.headers);
  rewriteSetCookieDomain(responseHeaders);
  if (!responseHeaders.has("Strict-Transport-Security")) {
    responseHeaders.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }

  if (canEdgeCache && upstream.status === 200) {
    if (isImmutableProxyAsset(url.pathname)) {
      responseHeaders.set("Cache-Control", "public, max-age=604800, s-maxage=604800, immutable");
    } else if (url.pathname === "/api/info") {
      responseHeaders.set("Cache-Control", "public, max-age=30, s-maxage=60");
    }
  }

  const response = new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });

  if (canEdgeCache && edgeCache && upstream.status === 200) {
    ctx.waitUntil(edgeCache.put(cacheKey, response.clone()));
  }

  return response;
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname, search } = url;

    if (pathname === "/index.html") {
      return Response.redirect(new URL("/" + search, url.origin).toString(), 301);
    }
    if (pathname === "/workspace.html") {
      return Response.redirect(new URL("/" + search, url.origin).toString(), 302);
    }

    if (isOriginDynamicPath(pathname)) {
      return proxyToOrigin(request, url, env, ctx);
    }

    if (pathname === "/download/tsw-v2.html" && env.ASSETS) {
      const dlReq = new Request(new URL("/tsw-v2.html", url.origin).toString(), request);
      const assetRes = await env.ASSETS.fetch(dlReq);
      if (assetRes.status !== 404) {
        const headers = new Headers(assetRes.headers);
        applyAssetHeaders(headers, "/tsw-v2.html");
        headers.set("Content-Disposition", 'attachment; filename="tsw-v2.html"');
        return new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        });
      }
    }

    // Serve all public files AND proxy JS/WASM bundles (/lib/core/*, /files/*) directly from Cloudflare Static Assets.
    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404) {
        const headers = new Headers(assetRes.headers);
        applyAssetHeaders(headers, pathname);
        return new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        });
      }
    }

    return proxyToOrigin(request, url, env, ctx);
  },
};
