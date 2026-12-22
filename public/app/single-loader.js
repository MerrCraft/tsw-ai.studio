(() => {
  if (window.__TSW_SINGLE_MOUNTED__) return;
  window.__TSW_SINGLE_MOUNTED__ = true;

  const mirrors = Array.isArray(window.TSW_MIRRORS) && window.TSW_MIRRORS.length
    ? window.TSW_MIRRORS.map((m) => String(m || "").replace(/\/+$/, "")).filter(Boolean)
    : ["https://tsw-ai-studio.alexc-dalbey.workers.dev", "https://tsw-v2.cloud.run"];

  const primary = String(window.TSW_RELAY_DOMAIN || mirrors[0] || "").replace(/\/+$/, "");
  const ordered = [primary, ...mirrors.filter((m) => m !== primary)].filter(Boolean);
  let currentIndex = 0;

  const style = document.createElement("style");
  style.textContent = [
    "html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#05070f;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#eef2ff}",
    "#tsw-shell-frame{position:fixed;inset:0;width:100%;height:100%;border:0;background:#05070f;opacity:0;transition:opacity .28s ease}",
    "#tsw-shell-frame.is-ready{opacity:1}",
    "#tsw-shell-loader{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#05070f;z-index:10;transition:opacity .25s ease}",
    "#tsw-shell-loader.is-hidden{opacity:0;pointer-events:none}",
    ".tsw-shell-spin{width:30px;height:30px;border-radius:50%;border:2.5px solid rgba(255,255,255,.14);border-top-color:#93c5fd;animation:tswSpin .75s linear infinite}",
    ".tsw-shell-msg{font-size:13px;letter-spacing:.02em;color:rgba(226,232,240,.75)}",
    ".tsw-shell-actions{display:none;gap:8px;margin-top:6px}",
    ".tsw-shell-actions.is-visible{display:flex}",
    ".tsw-shell-btn{appearance:none;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#f8fafc;padding:7px 14px;border-radius:8px;font-size:12px;cursor:pointer}",
    ".tsw-shell-btn:hover{background:rgba(255,255,255,.14)}",
    "@keyframes tswSpin{to{transform:rotate(360deg)}}"
  ].join("");
  document.head.appendChild(style);

  if (!document.body) {
    document.documentElement.appendChild(document.createElement("body"));
  }
  document.body.innerHTML = "";
  document.body.removeAttribute("style");

  const loader = document.createElement("div");
  loader.id = "tsw-shell-loader";

  const spinner = document.createElement("div");
  spinner.className = "tsw-shell-spin";

  const msg = document.createElement("div");
  msg.className = "tsw-shell-msg";
  msg.textContent = "Connecting to workspace...";

  const actions = document.createElement("div");
  actions.className = "tsw-shell-actions";

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "tsw-shell-btn";
  retryBtn.textContent = "Retry";

  const switchBtn = document.createElement("button");
  switchBtn.type = "button";
  switchBtn.className = "tsw-shell-btn";
  switchBtn.textContent = "Switch Server";

  actions.appendChild(retryBtn);
  if (ordered.length > 1) actions.appendChild(switchBtn);

  loader.appendChild(spinner);
  loader.appendChild(msg);
  loader.appendChild(actions);

  const frame = document.createElement("iframe");
  frame.id = "tsw-shell-frame";
  frame.title = document.title || "NumberPath";
  frame.allow = "fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; picture-in-picture; encrypted-media";
  frame.allowFullscreen = true;

  document.body.appendChild(frame);
  document.body.appendChild(loader);

  let loadTimer = null;
  let loaded = false;

  const hideLoader = () => {
    loaded = true;
    clearTimeout(loadTimer);
    frame.classList.add("is-ready");
    loader.classList.add("is-hidden");
    setTimeout(() => {
      if (loader.parentNode) loader.parentNode.removeChild(loader);
    }, 320);
  };

  const loadMirror = (index) => {
    currentIndex = index % ordered.length;
    const host = ordered[currentIndex];
    loaded = false;
    clearTimeout(loadTimer);
    actions.classList.remove("is-visible");
    msg.textContent = currentIndex === 0 ? "Connecting to workspace..." : "Switching to backup server...";
    frame.src = host + "/";

    loadTimer = setTimeout(() => {
      if (loaded) return;
      if (currentIndex + 1 < ordered.length) {
        loadMirror(currentIndex + 1);
      } else {
        msg.textContent = "Server is taking longer than expected.";
        actions.classList.add("is-visible");
      }
    }, 10000);
  };

  frame.addEventListener("load", () => {
    hideLoader();
  });

  retryBtn.addEventListener("click", () => loadMirror(currentIndex));
  switchBtn.addEventListener("click", () => loadMirror(currentIndex + 1));

  // Optional title/icon sync if the hosted TSW v2 page posts disguise updates
  window.addEventListener("message", (event) => {
    if (!ordered.includes(event.origin)) return;
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "tsw:cloak" && typeof data.title === "string") {
      document.title = data.title;
      if (typeof data.icon === "string" && data.icon) {
        let icon = document.querySelector('link[rel*="icon"]');
        if (!icon) {
          icon = document.createElement("link");
          icon.rel = "icon";
          document.head.appendChild(icon);
        }
        icon.href = data.icon;
      }
    }
  });

  loadMirror(0);
})();
