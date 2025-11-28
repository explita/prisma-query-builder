import { formatGroup, formatOrder, formatLimit } from "./formatters.js";
import { joinTypes, SQL_KEY_REGEX } from "./constants.js";
import { QuerySecurityError } from "./error.js";
import type { DBDriver, JoinType, QueryBuilder } from "../types.js";
import type { Sql } from "./prisma.js";

export function sanitizeKey(key: string): string {
  if (!SQL_KEY_REGEX.test(key)) {
    throw new QuerySecurityError(`Invalid key format: ${key}`);
  }

  return key;
}

export function validateQueryBuilder(condition: QueryBuilder) {
  if (
    condition.limit &&
    (!Array.isArray(condition.limit) || condition.limit.some((n) => n <= 0))
  ) {
    throw new QuerySecurityError("Limit must be positive numbers");
  }
}

export function validateTable(table?: string) {
  if (!table) {
    throw new QuerySecurityError("Table name is required");
  }
}

export function validatePage(page: number) {
  if (typeof page !== "number" || page < 1 || page > Number.MAX_SAFE_INTEGER) {
    throw new QuerySecurityError("Invalid page value");
  }
}

export function validateLimit(limit: number) {
  if (limit !== null && typeof limit !== "number") {
    throw new QuerySecurityError("Missing limit value");
  }
  if (limit !== null && (limit < 1 || limit > Number.MAX_SAFE_INTEGER)) {
    throw new QuerySecurityError("Invalid limit value");
  }
}

const JOIN_TYPES = new Set(joinTypes);

export function validateJoinType(type?: string): type is JoinType {
  return !type || JOIN_TYPES.has(type as JoinType);
}

export function isObjectGood<T extends object>(object: T | undefined): boolean {
  return (
    object !== undefined &&
    Object.prototype.toString.call(object) === "[object Object]" &&
    Object.keys(object).length > 0
  );
}

export function removePagination(sql: string): string {
  return sql
    .replace(/\s*(LIMIT|OFFSET)\s+\d+(\s*(,|OFFSET)\s*\d+)*/gi, "")
    .trim();
}

// Function to generate unsafe raw SQL with values interpolated
export function getUnsafeQuery(
  query: Sql,
  options: {
    groupBy?: string[];
    orderBy?: Record<string, "ASC" | "DESC">;
    limit?: number | number[];
    driver?: DBDriver;
  } = {}
) {
  if (!query.sql) return "";

  let sqlString = query.sql;
  const values = Array.isArray(query.values) ? [...query.values] : [];

  // Replace each ? with the corresponding value, properly escaped for SQL
  sqlString = sqlString.replace(/\?/g, () => {
    const value = values.shift();

    if (value === null || value === undefined) {
      return "NULL";
    }

    switch (typeof value) {
      case "string":
        return `'${value.replace(/'/g, "''")}'`;
      case "number":
      case "boolean":
        return String(value);
      case "object":
        if (value instanceof Date) {
          return `'${value.toISOString()}'`;
        }
        return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
      default:
        return "NULL";
    }
  });

  // Add GROUP BY clause if present
  if (options.groupBy?.length) {
    const groupByClause = formatGroup(options.groupBy);
    if (groupByClause) {
      sqlString += ` ${groupByClause}`;
    }
  }

  // Add ORDER BY clause if present
  if (options.orderBy && Object.keys(options.orderBy).length > 0) {
    const orderByClause = formatOrder(options.orderBy, options.driver);
    if (orderByClause) {
      sqlString += ` ${orderByClause}`;
    }
  }

  // Add LIMIT/OFFSET clause if present
  if (options.limit !== undefined) {
    const limitClause = formatLimit(options.limit);
    if (limitClause) {
      sqlString += ` ${limitClause}`;
    }
  }

  return sqlString.trim();
}
