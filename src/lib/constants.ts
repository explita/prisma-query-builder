export const MAX_QUERY_LENGTH = 10000;
export const MAX_WHERE_CLAUSES = 20;
export const SQL_KEY_REGEX = /^[a-zA-Z_][a-zA-Z0-9_.\s()]*$/;
export const MAX_QUERY_DEPTH = 5;

export const joinTypes = [
  "LEFT",
  "RIGHT",
  "OUTER",
  "INNER",
  "LEFT OUTER",
  "RIGHT OUTER",
] as const;

export const postgresOnlyOperator = [
  "iLike", // Case-insensitive LIKE
  "contains", // @> (contains array)
  "containedBy", // <@ (contained by array)
  "overlap", // && (overlap/intersection)
  "any", // ANY (array) or IN
  "jsonContains", // @> (JSON contains)
  "jsonHasKey", // ? (has key)
  "jsonHasAnyKeys", // ?| (has any of the keys)
  "jsonHasAllKeys", // ?& (has all keys)
] as const;
