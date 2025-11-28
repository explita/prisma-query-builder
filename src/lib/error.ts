export class QuerySecurityError extends Error {
  constructor(message: string) {
    super(`Query Security Error: ${message}`);
    this.name = "QuerySecurityError";
  }
}

export class QueryBuildError extends Error {
  constructor(message: string) {
    super(`Query Build Error: ${message}`);
    this.name = "QueryBuildError";
  }
}
