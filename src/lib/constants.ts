export const MAX_QUERY_LENGTH = 10000;
export const MAX_WHERE_CLAUSES = 20;
export const SQL_KEY_REGEX = /^[a-zA-Z_][a-zA-Z0-9_.]*$/;
export const MAX_QUERY_DEPTH = 5;

export const joinTypes = [
  "LEFT",
  "RIGHT",
  "OUTER",
  "INNER",
  "LEFT OUTER",
  "RIGHT OUTER",
] as const;
