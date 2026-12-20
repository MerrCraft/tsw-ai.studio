"use strict";
(function (global) {
	var responseSW = "/app/worker.js";
	var swAllowedHostnames = ["localhost", "127.0.0.1"];

	async function registerSW() {
		if (!navigator.serviceWorker) {
			if (
				location.protocol !== "https:" &&
				!swAllowedHostnames.includes(location.hostname)
			) {
				throw new Error("Service workers cannot be registered without https.");
			}
			throw new Error("Your browser doesn't support service workers.");
		}
		return navigator.serviceWorker.register(responseSW, { scope: "/", updateViaCache: "imports" });
	}

	global.registerSW = registerSW;
})(typeof window !== "undefined" ? window : globalThis);
