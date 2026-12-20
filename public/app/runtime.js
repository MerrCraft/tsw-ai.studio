"use strict";

/*
 * TSW browser engine bridge.
 * Keeps the existing window.TSWEngine interface used by the TSW UI.
 */
(function () {
	var controller = null;
	var loadCb = null;
	var readyFailed = false;
	var keepaliveTimer = null;
	var cachedTransport = null;
	var inFlightTransport = null;
	var libcurlGeneration = 0;

	var WORKER_SCRIPT_RE = /\/app\/worker\.js(?:\?|$)/i;

	function preloadAsset(href, asType, useCrossOrigin) {
		try {
			if (!document.head || document.head.querySelector('link[href="' + href + '"]')) return;
			var link = document.createElement("link");
			link.rel = "preload";
			link.as = asType;
			link.href = href;
			if (useCrossOrigin) link.crossOrigin = "anonymous";
			document.head.appendChild(link);
		} catch (e) {}
	}

	function loadScript(src) {
		return new Promise(function (resolve, reject) {
			var script = document.createElement("script");
			script.src = src;
			script.async = false;
			script.onload = resolve;
			script.onerror = function () {
				reject(new Error("Failed to load " + src));
			};
			document.head.appendChild(script);
		});
	}

	function emitEngineState(ok, err) {
		try {
			window.dispatchEvent(new CustomEvent("tsw-engine-state", { detail: { ok: ok, error: err || null } }));
		} catch (e) {}
	}

	function withTimeout(promise, ms, label) {
		return new Promise(function (resolve, reject) {
			var done = false;
			var timer = setTimeout(function () {
				if (done) return;
				done = true;
				reject(new Error(label || "Proxy initialization timed out."));
			}, ms);
			Promise.resolve(promise).then(function (val) {
				if (done) return;
				done = true;
				clearTimeout(timer);
				resolve(val);
			}, function (err) {
				if (done) return;
				done = true;
				clearTimeout(timer);
				reject(err);
			});
		});
	}

	function waitForState(worker, msTimeout) {
		if (!worker || worker.state === "activated" || worker.state === "redundant") {
			return Promise.resolve();
		}
		return new Promise(function (resolve) {
			var timeout = setTimeout(done, msTimeout || 8000);
			function done() {
				clearTimeout(timeout);
				worker.removeEventListener("statechange", onChange);
				resolve();
			}
			function onChange() {
				if (worker.state === "activated" || worker.state === "redundant") {
					done();
				}
			}
			worker.addEventListener("statechange", onChange);
		});
	}

	function isCurrentWorker(worker) {
		return !!(worker && WORKER_SCRIPT_RE.test(worker.scriptURL || ""));
	}

	function waitForController(registration, targetWorker, msTimeout) {
		var desired = targetWorker || registration.active;
		var currentCtrl = navigator.serviceWorker.controller;
		if (
			currentCtrl &&
			(currentCtrl === desired || (currentCtrl.state === "activated" && isCurrentWorker(currentCtrl)))
		) {
			return Promise.resolve(currentCtrl);
		}
		function requestClaim() {
			try {
				var target = (registration && registration.active && isCurrentWorker(registration.active)) ? registration.active : desired;
				if (target && typeof target.postMessage === "function") {
					target.postMessage({ $tsw$claim: true });
				}
			} catch (e) {}
		}
		requestClaim();
		return new Promise(function (resolve, reject) {
			var claimRetry = setTimeout(requestClaim, 550);
			var timeout = setTimeout(function () {
				clearTimeout(claimRetry);
				navigator.serviceWorker.removeEventListener("controllerchange", changed);
				var current = navigator.serviceWorker.controller;
				if (current && current.state === "activated" && isCurrentWorker(current)) {
					resolve(current);
					return;
				}
				reject(new Error("Service worker is not controlling this tab yet. Reload the page normally to activate the proxy."));
			}, msTimeout || 8000);
			function changed() {
				var active = navigator.serviceWorker.controller;
				var target = registration.active || desired;
				if (active && (active === target || active === desired || isCurrentWorker(active))) {
					clearTimeout(claimRetry);
					clearTimeout(timeout);
					navigator.serviceWorker.removeEventListener("controllerchange", changed);
					resolve(active);
				}
			}
			navigator.serviceWorker.addEventListener("controllerchange", changed);
		});
	}

	async function cleanupStaleServiceWorkers() {
		if (!navigator.serviceWorker || typeof navigator.serviceWorker.getRegistrations !== "function") return;
		try {
			var regs = await navigator.serviceWorker.getRegistrations();
			for (var i = 0; i < regs.length; i++) {
				var reg = regs[i];
				var w = reg.active || reg.waiting || reg.installing;
				if (w && !isCurrentWorker(w)) {
					try { await reg.unregister(); } catch (e) {}
				}
			}
		} catch (e) {}
	}

	async function resolveActivatedWorker(registration) {
		var currentCtrl = navigator.serviceWorker.controller;
		if (
			currentCtrl &&
			currentCtrl.state === "activated" &&
			registration.active === currentCtrl &&
			!registration.waiting &&
			!registration.installing &&
			isCurrentWorker(currentCtrl)
		) {
			return currentCtrl;
		}
		for (var attempt = 0; attempt < 3; attempt++) {
			if (registration.waiting) {
				try { registration.waiting.postMessage({ $tsw$skipWaiting: true }); } catch (e) {}
				await waitForState(registration.waiting, 8000);
			}
			if (registration.installing) {
				await waitForState(registration.installing, 8000);
			}
			if (registration.waiting && registration.waiting.state !== "activated") {
				try { registration.waiting.postMessage({ $tsw$skipWaiting: true }); } catch (e) {}
				await waitForState(registration.waiting, 8000);
			}
			if (registration.active && registration.active.state !== "activated" && registration.active.state !== "redundant") {
				await waitForState(registration.active, 8000);
			}
			var readyReg = await Promise.race([
				navigator.serviceWorker.ready,
				new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 3000); })
			]);
			var candidate =
				(registration.active && registration.active.state === "activated" && isCurrentWorker(registration.active) && registration.active) ||
				(readyReg && readyReg.active && readyReg.active.state === "activated" && isCurrentWorker(readyReg.active) && readyReg.active) ||
				(navigator.serviceWorker.controller &&
					navigator.serviceWorker.controller.state === "activated" &&
					isCurrentWorker(navigator.serviceWorker.controller) &&
					navigator.serviceWorker.controller);
			if (candidate) return candidate;
			if (navigator.serviceWorker.getRegistration) {
				var latest = await navigator.serviceWorker.getRegistration("/");
				if (latest) registration = latest;
			}
			await new Promise(function (resolve) { setTimeout(resolve, 250); });
		}
		return null;
	}

	async function registerServiceWorker() {
		if (typeof window.registerSW === "function") {
			return window.registerSW();
		}
		if (!navigator.serviceWorker) {
			if (
				location.protocol !== "https:" &&
				location.hostname !== "localhost" &&
				location.hostname !== "127.0.0.1"
			) {
				throw new Error("Service workers cannot be registered without https.");
			}
			throw new Error("Your browser doesn't support service workers.");
		}
		var fallbackRegister = function () {
			return navigator.serviceWorker.register("/app/worker.js", { scope: "/", updateViaCache: "imports" });
		};
		window.registerSW = fallbackRegister;
		return fallbackRegister();
	}

	async function ensureServiceWorkerReady(isRetry) {
		await cleanupStaleServiceWorkers();
		var registration = await withTimeout(registerServiceWorker(), 10000, "Service worker registration timed out.");
		var serviceworker = await resolveActivatedWorker(registration);
		if (!serviceworker) {
			if (isRetry && registration && typeof registration.update === "function") {
				try { await withTimeout(registration.update(), 5000, "Service worker update timed out."); } catch (e) {}
			} else {
				await cleanupStaleServiceWorkers();
				registration = await withTimeout(registerServiceWorker(), 10000, "Service worker registration timed out.");
			}
			serviceworker = await resolveActivatedWorker(registration);
		}
		if (!serviceworker || serviceworker.state !== "activated" || !isCurrentWorker(serviceworker)) {
			throw new Error("Service worker did not activate.");
		}
		if (navigator.serviceWorker.controller !== serviceworker) {
			var alreadyActivated = !registration.installing && !registration.waiting && serviceworker.state === "activated";
			serviceworker = await waitForController(registration, serviceworker, alreadyActivated ? 5000 : 10000);
		}
		return serviceworker;
	}

	async function loadCoreScripts() {
		preloadAsset("/lib/core/scramjet.wasm", "fetch", true);

		var pending = [];
		if (!window.$scramjet) pending.push(loadScript("/lib/core/scramjet.js"));
		if (!window.$scramjetController) pending.push(loadScript("/files/ctrl/controller.api.js"));
		if (!window.$scramjetUtils) pending.push(loadScript("/files/utils/scramjet-utils.js"));
		if (pending.length) {
			await Promise.all(pending);
		}
	}

	function headersToObject(headers) {
		var headersObj = {};
		if (!headers) return headersObj;
		if (typeof headers[Symbol.iterator] === "function") {
			for (var pair of headers) {
				if (pair && pair.length >= 2) {
					headersObj[pair[0]] = pair[1];
				}
			}
		} else if (typeof headers === "object") {
			Object.keys(headers).forEach(function (k) {
				headersObj[k] = headers[k];
			});
		}
		return headersObj;
	}

	function attachTransientRetry(transport) {
		if (!transport || transport.__tswRetryWrapped || typeof transport.request !== "function") {
			return transport;
		}
		transport.__tswRetryWrapped = true;
		var origTransportRequest = transport.request.bind(transport);
		var resetSessionPromise = null;
		var resetLibcurlSession = function () {
			if (resetSessionPromise) return resetSessionPromise;
			resetSessionPromise = Promise.resolve().then(function () {
				if (transport.session && typeof transport.session.constructor === "function") {
					var prevSession = transport.session;
					var SessionCtor = prevSession.constructor;
					var freshSession = new SessionCtor({ proxy: transport.proxy });
					if (typeof freshSession.set_connections === "function") {
						freshSession.set_connections(80, 32, 6);
					}
					transport.session = freshSession;
					setTimeout(function () {
						try {
							if (prevSession && typeof prevSession.close === "function") {
								prevSession.close();
							}
						} catch (e) {}
					}, 5000);
				}
			}).finally(function () {
				setTimeout(function () {
					resetSessionPromise = null;
				}, 250);
			});
			return resetSessionPromise;
		};

		transport.request = async function (remote, method, body, headers, signal) {
			var replayableBody =
				body == null ||
				typeof body === "string" ||
				body instanceof ArrayBuffer ||
				ArrayBuffer.isView(body);
			var maxAttempts = replayableBody ? 3 : 1;
			var lastErr;
			var targetRemote = remote;
			var triedHttpsUpgrade = false;
			var upperMethod = String(method || "GET").toUpperCase();
			var canUpgradeHttp =
				(upperMethod === "GET" || upperMethod === "HEAD") &&
				targetRemote &&
				targetRemote.protocol === "http:" &&
				!/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(targetRemote.hostname || "");

			for (var attempt = 1; attempt <= maxAttempts; attempt++) {
				try {
					return await origTransportRequest(targetRemote, method, body, headers, signal);
				} catch (err) {
					lastErr = err;
					var msg = String((err && err.message) || err || "");
					var isTransient = /\berror code (?:7|35|52|55|56)\b/i.test(msg);
					if (!isTransient || (signal && signal.aborted)) {
						throw err;
					}
					if (canUpgradeHttp && !triedHttpsUpgrade && attempt >= 2) {
						triedHttpsUpgrade = true;
						try {
							targetRemote = new URL(targetRemote.href.replace(/^http:/i, "https:"));
						} catch (e) {}
					}
					if (attempt >= maxAttempts) {
						throw err;
					}
					await resetLibcurlSession();
					await new Promise(function (resolve) {
						setTimeout(resolve, 120 * attempt);
					});
				}
			}
			throw lastErr;
		};
		return transport;
	}

	function escapeHtml(str) {
		return String(str == null ? "" : str)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	function describeUpstreamError(err) {
		var msg = String((err && err.message) || err || "");
		var codeMatch = msg.match(/\berror code (\d+)\b/i);
		var code = codeMatch ? parseInt(codeMatch[1], 10) : 0;
		if (code === 6) {
			return {
				title: "Site could not be found",
				detail: "The domain name could not be resolved (ERR_NAME_NOT_RESOLVED). Check the address for typos.",
				codeLabel: "ERR_NAME_NOT_RESOLVED"
			};
		}
		if (code === 7 || code === 28) {
			return {
				title: "Couldn't reach this site",
				detail: "The remote server refused the connection or timed out (ERR_CONNECTION_TIMED_OUT).",
				codeLabel: "ERR_CONNECTION_TIMED_OUT"
			};
		}
		if (code === 35 || code === 51 || code === 60) {
			return {
				title: "Secure connection failed",
				detail: "The site's SSL handshake failed when connecting through the proxy.",
				codeLabel: "SSL handshake failed"
			};
		}
		if (code === 52 || code === 55 || code === 56) {
			return {
				title: "This site didn't send a response",
				detail: "The remote server closed the connection without sending any data (ERR_EMPTY_RESPONSE). The site may be offline or blocking proxy traffic.",
				codeLabel: "ERR_EMPTY_RESPONSE"
			};
		}
		return {
			title: "This site can't be reached",
			detail: "The proxy couldn't load this page right now. The site may be offline or refusing connections.",
			codeLabel: "502 Bad Gateway"
		};
	}

	function buildUpstreamErrorHtml(targetUrl, err) {
		var info = describeUpstreamError(err);
		var safeUrl = escapeHtml(targetUrl || "");
		var safeTitle = escapeHtml(info.title);
		var safeDetail = escapeHtml(info.detail);
		var safeCode = escapeHtml(info.codeLabel);
		return (
			"<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
			"<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
			"<title>" + safeTitle + "</title>" +
			"<style>" +
			"html,body{margin:0;height:100%;background:#0b101b;color:#e6edf7;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}" +
			"body{display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}" +
			".card{max-width:460px;width:100%;background:#121a2b;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:24px;box-shadow:0 18px 48px rgba(0,0,0,.45)}" +
			"h1{margin:0 0 10px;font-size:20px;line-height:1.3;color:#f8fafc}" +
			"p{margin:0 0 14px;font-size:14px;line-height:1.55;color:#a5b4cc}" +
			".url{margin:0 0 14px;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);font-size:12px;color:#cbd5e1;word-break:break-all}" +
			".code{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#7c8da8;margin-bottom:16px}" +
			"button{appearance:none;border:0;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:600;cursor:pointer;background:#3b82f6;color:#fff}" +
			"button:hover{background:#2563eb}" +
			"</style></head><body><main class=\"card\">" +
			"<h1>" + safeTitle + "</h1>" +
			"<p>" + safeDetail + "</p>" +
			(safeUrl ? "<div class=\"url\">" + safeUrl + "</div>" : "") +
			"<div class=\"code\">" + safeCode + "</div>" +
			"<button type=\"button\" onclick=\"location.reload()\">Try again</button>" +
			"</main></body></html>"
		);
	}

	function attachFrameErrorHandler(tabFrame) {
		if (!tabFrame || !tabFrame.hooks || !tabFrame.hooks.error || !tabFrame.hooks.error.request) return;
		var Tap = window.$scramjet && window.$scramjet.Tap;
		if (!Tap || typeof Tap.tap !== "function") return;
		Tap.tap(tabFrame.hooks.error.request, function (ctx, props) {
			var rawReq = ctx && ctx.rawrequest;
			var err = ctx && ctx.error;
			props.suppressError = true;
			var dest = rawReq && rawReq.destination;
			var mode = rawReq && rawReq.mode;
			var isDocument = dest === "document" || dest === "iframe" || mode === "navigate";
			if (isDocument) {
				var targetUrl = "";
				try {
					if (rawReq && rawReq.rawUrl) {
						if (window.$scramjet && typeof window.$scramjet.unrewriteUrl === "function" && tabFrame.context) {
							targetUrl = window.$scramjet.unrewriteUrl(rawReq.rawUrl, tabFrame.context) || "";
						}
						if (!targetUrl) {
							var parsed = new URL(rawReq.rawUrl);
							var prefixPath = new URL(tabFrame.prefix, location.origin).pathname;
							if (parsed.pathname.indexOf(prefixPath) === 0) {
								targetUrl = decodeURIComponent(parsed.pathname.slice(prefixPath.length));
							}
						}
					}
				} catch (e) {}
				props.setResponse = {
					body: buildUpstreamErrorHtml(targetUrl, err),
					status: 502,
					statusText: "Bad Gateway",
					headers: [
						["content-type", "text/html; charset=utf-8"],
						["cache-control", "no-store"]
					]
				};
				return;
			}
			props.setResponse = {
				body: "",
				status: 502,
				statusText: "Bad Gateway",
				headers: [
					["content-type", "text/plain; charset=utf-8"],
					["cache-control", "no-store"]
				]
			};
		});
	}

	async function initStreamingLibcurl(wispUrl, cacheBust) {
		var mod = await import("/files/wasm/libcurl.mjs" + cacheBust);
		var libcurl = mod && (mod.libcurl || mod.default);
		if (!libcurl || typeof libcurl.load_wasm !== "function") {
			throw new Error("Streaming transport runtime did not expose load_wasm.");
		}
		if (!libcurl.ready) {
			await libcurl.load_wasm("/files/wasm/libcurl.wasm");
		}
		if (!libcurl.ready) {
			throw new Error("Streaming transport runtime did not become ready.");
		}
		libcurl.logger = function (type, text) {
			if (type === "error" && /Request ".*" failed with error code \d+/i.test(String(text || ""))) {
				console.warn(text);
				return;
			}
			if (type === "warn") console.warn(text);
			else if (type === "error") console.error(text);
			else console.log(text);
		};
		libcurl.transport = "wisp";
		libcurl.set_websocket(wispUrl);
		var session = new libcurl.HTTPSession({});
		if (typeof session.set_connections === "function") {
			session.set_connections(80, 32, 6);
		}
		return attachTransientRetry({
			session: session,
			wisp: wispUrl,
			transport: "wisp",
			connections: [80, 32, 6],
			ready: true,
			init: function () { return Promise.resolve(); },
			meta: function () { return Promise.resolve(); },
			request: async function (remote, method, body, headers, signal) {
				var payload = await this.session.fetch(remote.href, {
					method: method,
					headers: headersToObject(headers),
					body: body,
					redirect: "manual",
					signal: signal
				});
				return {
					body: payload.body,
					headers: payload.raw_headers,
					status: payload.status,
					statusText: payload.statusText
				};
			},
			connect: function (url, protocols, requestHeaders, onopen, onmessage, onclose, onerror) {
				var socket = new libcurl.WebSocket(url.toString(), protocols, {
					headers: headersToObject(requestHeaders)
				});
				socket.binaryType = "arraybuffer";
				socket.onopen = function () { onopen("", ""); };
				socket.onclose = function (event) { onclose(event.code, event.reason); };
				socket.onerror = function () { onerror(""); };
				socket.onmessage = function (event) { onmessage(event.data); };
				return [
					function (data) { socket.send(data); },
					function (code, reason) { socket.close(code, reason); }
				];
			}
		});
	}

	async function initBundledLibcurl(wispUrl, cacheBust) {
		var abortErr = null;
		var abortReject = null;
		function onAbort(ev) {
			var detail = ev && ev.detail != null ? String(ev.detail) : "WASM initialization aborted.";
			abortErr = new Error("Transport aborted: " + detail);
			if (abortReject) abortReject(abortErr);
		}
		document.addEventListener("libcurl_abort", onAbort, { once: true });
		try {
			var transportModule = await import("/files/net/index.mjs" + cacheBust);
			var LibcurlClient = transportModule.default;
			if (typeof LibcurlClient !== "function") {
				throw new Error("Bundled transport did not load.");
			}
			var transport = new LibcurlClient({
				wisp: wispUrl,
				connections: [80, 32, 6]
			});
			if (abortErr) throw abortErr;
			if (typeof transport.init === "function") {
				var abortPromise = new Promise(function (_, reject) {
					abortReject = reject;
				});
				await Promise.race([transport.init(), abortPromise]);
			}
			return attachTransientRetry(transport);
		} finally {
			document.removeEventListener("libcurl_abort", onAbort);
		}
	}

	async function prepareLibcurlTransport(wispUrl, isRetry) {
		if (cachedTransport && cachedTransport.ready && cachedTransport.session) {
			return cachedTransport;
		}
		if (inFlightTransport && !isRetry) {
			return inFlightTransport;
		}
		if (isRetry) {
			libcurlGeneration += 1;
		}
		var cacheBust = libcurlGeneration > 0 ? ("?v=" + libcurlGeneration) : "";

		inFlightTransport = (async function () {
			try {
				var streamingTransport = await withTimeout(
					initStreamingLibcurl(wispUrl, cacheBust),
					22000,
					"Transport timed out while initializing."
				);
				cachedTransport = streamingTransport;
				return streamingTransport;
			} catch (streamErr) {
				console.warn("Streaming transport initialization fell back to bundled transport:", streamErr && streamErr.message ? streamErr.message : streamErr);
				libcurlGeneration += 1;
				var fallbackBust = "?v=" + libcurlGeneration;
				var bundledTransport = await withTimeout(
					initBundledLibcurl(wispUrl, fallbackBust),
					22000,
					"Transport timed out while initializing."
				);
				cachedTransport = bundledTransport;
				return bundledTransport;
			}
		})();

		try {
			return await inFlightTransport;
		} catch (err) {
			inFlightTransport = null;
			cachedTransport = null;
			throw err;
		}
	}

	async function setupCore(isRetry) {
		var scheme = location.protocol === "https:" ? "wss:" : "ws:";
		var wispUrl = scheme + "//" + location.host + "/app/stream/";

		preloadAsset("/files/wasm/libcurl.wasm", "fetch", true);
		preloadAsset("/files/ctrl/controller.api.js", "script", false);
		preloadAsset("/files/wasm/libcurl.mjs", "script", true);

		var results = await Promise.all([
			ensureServiceWorkerReady(isRetry),
			loadCoreScripts(),
			prepareLibcurlTransport(wispUrl, isRetry)
		]);

		var serviceworker = results[0];
		var transport = results[2];

		var api = window.$scramjetController;
		if (!api || typeof api.Controller !== "function") {
			throw new Error("Core controller bundle did not load.");
		}

		controller = new api.Controller({
			serviceworker: serviceworker,
			transport: transport,
			config: {
				prefix: "/lib/core/",
				scramjetPath: "/lib/core/scramjet.js",
				wasmPath: "/lib/core/scramjet.wasm",
				injectPath: "/files/ctrl/controller.inject.js"
			}
		});
		var waitResolved = false;
		var portRetryTimer = setTimeout(function () {
			if (!waitResolved && controller && typeof controller.setupMessagePort === "function") {
				try {
					if (serviceworker && typeof serviceworker.postMessage === "function") {
						serviceworker.postMessage({ $tsw$claim: true });
					}
					controller.setupMessagePort();
				} catch (e) {}
			}
		}, 900);
		try {
			await withTimeout(controller.wait(), 15000, "Service worker controller handshake timed out.");
			waitResolved = true;
		} finally {
			clearTimeout(portRetryTimer);
		}

		// Keep the service worker alive; this is a message, not a network request.
		if (keepaliveTimer) clearInterval(keepaliveTimer);
		keepaliveTimer = setInterval(function () {
			navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage("keepalive");
		}, 15000);
	}

	async function setup(isRetry) {
		try {
			await withTimeout(setupCore(isRetry), 42000, "Engine startup timed out.");
		} catch (firstErr) {
			if (isRetry) throw firstErr;
			console.warn("TSW runtime initial setup retrying once:", firstErr && firstErr.message ? firstErr.message : firstErr);
			await new Promise(function (resolve) { setTimeout(resolve, 600); });
			await withTimeout(setupCore(true), 42000, "Engine startup timed out.");
		}
	}

	var ready = null;
	var started = false;

	function ensureReady() {
		if (!ready || readyFailed) {
			var isRetry = readyFailed;
			readyFailed = false;
			started = true;
			if (window.TSWEngine) {
				window.TSWEngine.started = true;
				window.TSWEngine.lastError = null;
			}
			emitEngineState(null, null);
			ready = setup(isRetry).then(function () {
				if (window.TSWEngine) window.TSWEngine.lastError = null;
				emitEngineState(true, null);
			}).catch(function (err) {
				readyFailed = true;
				if (window.TSWEngine) window.TSWEngine.lastError = err;
				emitEngineState(false, err);
				console.error(isRetry ? "TSW runtime retry failed:" : "TSW runtime setup failed:", err);
				throw err;
			});
			if (window.TSWEngine) window.TSWEngine.ready = ready;
		}
		return ready;
	}

	var framesByContainer = new WeakMap();
	var activeFrame = null;

	function decodeFrameUrl(targetFrame) {
		try {
			if (!targetFrame || !targetFrame.element || !targetFrame.prefix) return undefined;
			var href = targetFrame.element.contentWindow.location.href;
			if (!href || href === "about:blank") return undefined;
			if (window.$scramjet && typeof window.$scramjet.unrewriteUrl === "function" && targetFrame.context) {
				var unrewritten = window.$scramjet.unrewriteUrl(href, targetFrame.context);
				if (unrewritten && /^https?:\/\//i.test(unrewritten)) return unrewritten;
			}
			var current = new URL(href);
			var prefixPath = new URL(targetFrame.prefix, location.origin).pathname;
			if (current.pathname.indexOf(prefixPath) !== 0) return undefined;
			var encoded = current.pathname.slice(prefixPath.length);
			if (!encoded) return undefined;
			var decoded = decodeURIComponent(encoded);
			return /^https?:\/\//i.test(decoded) ? decoded : undefined;
		} catch (e) {
			return undefined;
		}
	}

	function win() {
		try {
			return activeFrame && activeFrame.element && activeFrame.element.contentWindow;
		} catch (e) {
			return null;
		}
	}

	function clearContainerContent(container) {
		container.innerHTML = "";
	}

	function prewarmOnUrlFocus(ev) {
		var el = ev && ev.target;
		if (!el || started) return;
		if (el.id === "home-input" || el.id === "addr") {
			document.removeEventListener("focusin", prewarmOnUrlFocus, true);
			Promise.resolve(ensureReady()).catch(function () {});
		}
	}
	if (typeof document !== "undefined") {
		document.addEventListener("focusin", prewarmOnUrlFocus, true);
	}

	window.TSWEngine = {
		ready: ready,
		started: started,
		lastError: null,
		ensureReady: ensureReady,
		setActiveContainer: function (container) {
			if (!container) return;
			var existing = framesByContainer.get(container);
			if (existing) activeFrame = existing;
		},
		open: function (url, container) {
			if (!controller) throw new Error("Runtime is not ready.");
			var tabFrame = framesByContainer.get(container);
			if (!tabFrame || tabFrame.element.parentNode !== container) {
				clearContainerContent(container);
				var iframe = document.createElement("iframe");
				iframe.className = "sj-frame";
				iframe.style.width = "100%";
				iframe.style.height = "100%";
				iframe.style.border = "0";
				var plugins = [];
				var utils = window.$scramjetUtils;
				if (utils && typeof utils.UrlWatcherPlugin === "function") {
					plugins.push(new utils.UrlWatcherPlugin(function (navUrl) {
						if (navUrl && /^https?:\/\//i.test(navUrl) && loadCb) {
							loadCb(navUrl, container);
						}
					}));
				}
				tabFrame = controller.createFrame(iframe, { plugins: plugins });
				attachFrameErrorHandler(tabFrame);
				tabFrame.element.addEventListener("load", function () {
					if (loadCb) loadCb(decodeFrameUrl(tabFrame), container);
				});
				framesByContainer.set(container, tabFrame);
				container.appendChild(tabFrame.element);
			}
			activeFrame = tabFrame;
			tabFrame.go(url);
			return tabFrame;
		},
		back: function () {
			if (activeFrame && typeof activeFrame.back === "function") return activeFrame.back();
			var w = win();
			if (w) w.history.back();
		},
		forward: function () {
			if (activeFrame && typeof activeFrame.forward === "function") return activeFrame.forward();
			var w = win();
			if (w) w.history.forward();
		},
		reload: function () {
			if (activeFrame && typeof activeFrame.reload === "function") return activeFrame.reload();
			var w = win();
			if (w) w.location.reload();
		},
		onload: function (cb) {
			loadCb = cb;
		}
	};
})();
