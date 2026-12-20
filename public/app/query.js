"use strict";
/**
 *
 * @param {string} input
 * @param {string} template Template for a search query.
 * @returns {string} Fully qualified URL
 */
function search(input, template) {
	try {
		return new URL(input).toString();
	} catch (err) {
		// input was not a valid URL
	}

	try {
		const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(input);
		const url = new URL(`${isLocal ? "http" : "https"}://${input}`);
		if (url.hostname.includes(".") || isLocal) return url.toString();
	} catch (err) {
		// input was not valid URL
	}

	return template.replace("%s", encodeURIComponent(input));
}
