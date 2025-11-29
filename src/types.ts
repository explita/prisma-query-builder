import { joinTypes, postgresOnlyOperator } from "./lib/constants.js";
import type { Sql } from "./lib/prisma.js";

export type DBDriver = "postgres" | "mysql" | "sqlite";

export type CommonWhereOperator =
  | "eq" // =
  | "neq" // !=
  | "gt" // >
  | "gte" // >=
  | "lt" // <
  | "lte" // <=
  | "like" // LIKE
  | "notLike" // NOT LIKE
  | "in" // IN
  | "notIn" // NOT IN
  | "is" // IS NULL/NOT NULL
  | "btw" // BETWEEN
  | "startsWith" // LIKE 'value%'
  | "endsWith" // LIKE '%value'
  | "contains" // LIKE '%value%'
  | "regexp"; // REGEXP/RLIKE

// PostgreSQL-specific operators
export type PostgresWhereOperator = (typeof postgresOnlyOperator)[number];

// Combined type
export type WhereOperator = CommonWhereOperator | PostgresWhereOperator;

export type WhereValue = string | number | boolean | null | undefined;
export type WhereArrayValue = string[] | number[] | Date[];

type SameTypeTuple<T> = [T, T];

export type WhereCondition = {
  [K in WhereOperator]?: K extends "in" | "notIn"
    ? WhereValue[]
    : K extends "btw"
    ? number extends WhereValue
      ? SameTypeTuple<number> | SameTypeTuple<Date>
      : never
    : K extends
        | "startsWith"
        | "endsWith"
        | "contains"
        | "like"
        | "notLike"
        | "iLike"
        | "regexp"
    ? string
    : K extends "contains" | "containedBy" | "overlap" | "any"
    ? any[]
    : K extends "jsonHasKey" | "jsonHasAnyKeys" | "jsonHasAllKeys"
    ? string | string[]
    : WhereValue;
} & {
  value?: WhereValue;
};

export type WhereField = WhereValue | WhereCondition;

export type Where =
  | {
      [key: string]: WhereField;
    }
  | {
      OR: Where[];
    };

export type JoinType = (typeof joinTypes)[number];

export type Join = {
  table: string;
  type?: JoinType;
  conditions: Record<string, WhereValue>;
};

export type Order = Record<string, "ASC" | "DESC">;

export type QueryBuilder = {
  prisma?: any;
  select?: string[];
  table?: string;
  where?: Where;
  join?: Join[];
  groupBy?: string[];
  orderBy?: Order;
  limit?: number | number[];
} & Omit<GlobalConfig, "pagination">;

export type GlobalConfig = {
  // Database
  driver?: DBDriver;

  // Pagination
  pagination?: {
    defaultPageSize?: number;
    maxPageSize?: number;
  };

  // Behavior
  logQueries?: boolean;
  throwOnEmpty?: boolean;

  //Performance
  queryTimeout?: number;
  enableCache?: boolean;
  cacheTtl?: number; // in seconds
};

export type InternalQueryBuilder = QueryBuilder & Omit<GlobalConfig, "driver">;

export type PaginationOptions = {
  page: number;
  limit?: number;
};

export type PaginatedResult<T = any> = [T, PaginationMetadata];

export type PaginationMetadata = {
  isFirstPage: boolean;
  isLastPage: boolean;
  currentPage: number;
  previousPage: number | null;
  nextPage: number | null;
  totalCount: number;
  page: number;
  limit: number;
  pageCount: number;
  numberStarts: number;
};

export type ExecuteQuery = {
  <T = any>(): Promise<T> & {
    paginate: (options: PaginationOptions) => Promise<PaginatedResult<T>>;
  };
  paginate: <T = any>(
    options: PaginationOptions
  ) => Promise<PaginatedResult<T>>;
};

export type QueryBuilderResult = {
  raw: Sql;
  toSQL: () => string;
  toParams: () => unknown[];
  exec: ExecuteQuery;
  /**
   * Get the raw SQL query string.
   *
   * For debugging or when you need to copy-paste a query into a database client, you can use the `$unsafeQuery` property. This returns the raw SQL with all values directly interpolated. **Warning**: This is not safe for use with user input as it's vulnerable to SQL injection.
   */
  $unsafeQuery: string;
};
