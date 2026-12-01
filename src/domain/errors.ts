/**
 * An expected, user-facing domain failure. Server functions may return this
 * message to the user; unexpected errors are logged and replaced by a generic
 * message so database or runtime details do not leak into the interface.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}
