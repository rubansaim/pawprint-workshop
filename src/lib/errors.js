export class HttpError extends Error {
  /** `extra` is merged into the JSON error body, e.g. { fields } or { shortages }. */
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
