import { PrismaClient } from "@prisma/client/extension";
import { joinTypes } from "./lib/constants.js";
import type { Sql } from "./lib/prisma.js";

export type DBDriver = "postgres" | "mysql" | "sqlite";

export type WhereOperator =
  | "eq" // =
  | "neq" // !=
  | "gt" // >
  | "gte" // >=
  | "lt" // <
  | "lte" // <=
  | "like" // LIKE
  | "in" // IN
  | "is"; // IS NULL/NOT NULL

export type WhereValue =
  | string
  | number
  | Date
  | boolean
  | null
  | string[]
  | number[];

export type WhereCondition = {
  [K in WhereOperator]?: WhereValue;
} & {
  // Allow direct value (shorthand for eq)
  value?: WhereValue;
};

export type WhereField = WhereValue | WhereCondition;

export type Where = {
  AND?: Where;
  OR?: Where[];
} & {
  [key: string]: WhereField | WhereField[];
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
