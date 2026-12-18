/* Error types. Every error leaves the API as { error: "..." } with its status. */
class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

module.exports = { HttpError };
