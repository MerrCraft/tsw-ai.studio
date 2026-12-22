(async () => {
  const mirrors = __TSW_MIRRORS__;
  const loaderPath = __TSW_LOADER_PATH__;
  const timeoutMs = __TSW_TIMEOUT_MS__;

  const isValidScript = (text) => {
    if (!text || text.length < 180 || text.trim().startsWith("<")) return false;
    const opens = (text.match(/[{[(]/g) || []).length;
    const closes = (text.match(/[}\])]/g) || []).length;
    return /\b(function|const|let|var|async|await|if|return)\b/.test(text) && Math.abs(opens - closes) <= 4;
  };

  const mountFallbackFrame = (targetOrigin) => {
    const base = String(targetOrigin || mirrors[0] || "").replace(/\/+$/, "");
    if (!base) return;
    window.TSW_RELAY_DOMAIN = base;
    window.TSW_MIRRORS = mirrors;
    const htmlEl = document.documentElement;
    htmlEl.style.margin = "0";
    htmlEl.style.padding = "0";
    htmlEl.style.width = "100%";
    htmlEl.style.height = "100%";
    htmlEl.style.overflow = "hidden";
    htmlEl.style.background = "#000";
    if (document.body) {
      document.body.innerHTML = "";
      document.body.style.margin = "0";
      document.body.style.padding = "0";
      document.body.style.width = "100%";
      document.body.style.height = "100%";
      document.body.style.overflow = "hidden";
      document.body.style.background = "#000";
      const frame = document.createElement("iframe");
      frame.src = base + "/";
      frame.title = document.title || "NumberPath";
      frame.allow = "fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; picture-in-picture; encrypted-media";
      frame.allowFullscreen = true;
      frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;background:#000;";
      document.body.appendChild(frame);
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch {}
  }, timeoutMs);

  const probeMirror = async (baseUrl) => {
    const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
    const res = await fetch(cleanBase + loaderPath, {
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    if (!isValidScript(text)) throw new Error("Invalid loader");
    return { baseUrl: cleanBase, text };
  };

  try {
    const winner = await Promise.any(mirrors.map(probeMirror));
    clearTimeout(timer);
    try { controller.abort(); } catch {}
    window.TSW_RELAY_DOMAIN = winner.baseUrl;
    window.TSW_MIRRORS = mirrors;
    const script = document.createElement("script");
    script.textContent = winner.text;
    document.head.appendChild(script);
  } catch {
    clearTimeout(timer);
    // Fallback if remote single-loader.js isn't deployed yet or CORS fetch is blocked:
    // probe favicon/root via no-cors to pick the fastest live host, then mount fullscreen frame.
    let picked = mirrors[0];
    try {
      const fbController = new AbortController();
      const fbTimer = setTimeout(() => {
        try { fbController.abort(); } catch {}
      }, 4500);
      picked = await Promise.any(
        mirrors.map(async (m) => {
          const clean = String(m || "").replace(/\/+$/, "");
          await fetch(clean + "/favicon.ico", { mode: "no-cors", cache: "no-store", signal: fbController.signal });
          return clean;
        })
      );
      clearTimeout(fbTimer);
      try { fbController.abort(); } catch {}
    } catch {}
    mountFallbackFrame(picked);
  }
})();
