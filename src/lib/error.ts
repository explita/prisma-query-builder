export class QuerySecurityError extends Error {
  constructor(message: string) {
    super(`${message}`);
    this.name = "QuerySecurityError";
  }
}

export class QueryBuildError extends Error {
  constructor(message: string) {
    super(`${message}`);
    this.name = "QueryBuildError";
  }
}
