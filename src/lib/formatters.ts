import type {
  WhereOperator,
  WhereValue,
  WhereCondition,
  WhereField,
  Where,
  Join,
  Order,
  QueryBuilder,
} from "../types.js";
import { QueryBuildError } from "./error.js";
import { join, raw, sql, Sql } from "./prisma.js";
import { sanitizeKey } from "./utils.js";

function isWhereCondition(value: WhereField): value is WhereCondition {
  return (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Date) &&
    !Array.isArray(value)
  );
}

function parseWhereCondition(key: string, condition: WhereCondition): Sql {
  const sanitizedKey = sanitizeKey(key);

  // Handle direct value (shorthand for eq)
  if ("value" in condition && condition.value !== undefined) {
    return formatOperatorCondition(sanitizedKey, "eq", condition.value);
  }

  // Handle operators
  for (const [operator, value] of Object.entries(condition)) {
    if (value !== undefined && operator !== "value") {
      return formatOperatorCondition(
        sanitizedKey,
        operator as WhereOperator,
        value
      );
    }
  }

  throw new QueryBuildError(`Invalid condition for key: ${key}`);
}

function formatOperatorCondition(
  key: string,
  operator: WhereOperator,
  value: WhereValue
): Sql {
  switch (operator) {
    case "eq":
      return value == null
        ? raw(`${key} IS NULL`)
        : sql`${raw(key)} = ${value}`;

    case "neq":
      return value == null
        ? raw(`${key} IS NOT NULL`)
        : sql`${raw(key)} != ${value}`;

    case "gt":
      if (value == null)
        throw new QueryBuildError(
          `GT operator requires a non-null value for key: ${key}`
        );
      return sql`${raw(key)} > ${value}`;

    case "gte":
      if (value == null)
        throw new QueryBuildError(
          `GTE operator requires a non-null value for key: ${key}`
        );
      return sql`${raw(key)} >= ${value}`;

    case "lt":
      if (value == null)
        throw new QueryBuildError(
          `LT operator requires a non-null value for key: ${key}`
        );
      return sql`${raw(key)} < ${value}`;

    case "lte":
      if (value == null)
        throw new QueryBuildError(
          `LTE operator requires a non-null value for key: ${key}`
        );
      return sql`${raw(key)} <= ${value}`;

    case "like":
      if (value == null)
        throw new QueryBuildError(
          `LIKE operator requires a non-null value for key: ${key}`
        );
      return sql`${raw(key)} LIKE ${value}`;

    case "in":
      if (!Array.isArray(value))
        throw new QueryBuildError(
          `IN operator requires an array for key: ${key}`
        );
      if (value.length === 0) return raw("1 = 0"); // Empty IN clause = false
      return sql`${raw(key)} IN (${join(value)})`;

    case "is":
      if (value === null) return raw(`${key} IS NULL`);
      if (value === true) return raw(`${key} IS NOT NULL`);
      throw new QueryBuildError(
        `IS operator requires null or true for key: ${key}`
      );

    default:
      throw new QueryBuildError(`Unsupported operator: ${operator}`);
  }
}

function formatWhereField(key: string, field: WhereField): Sql {
  // Simple value (shorthand for equality)
  if (!isWhereCondition(field)) {
    return formatOperatorCondition(key, "eq", field);
  }

  // Complex condition with operators
  return parseWhereCondition(key, field);
}

export function formatClauses(where: Where): Sql[] {
  const clauses: Sql[] = [];

  Object.entries(where).forEach(([key, value]) => {
    if (key === "AND" || key === "OR") return; // Skip logical operators here

    if (Array.isArray(value)) {
      // Handle array of conditions (OR implicit)
      const orClauses = value.map((item: WhereField) =>
        formatWhereField(key, item)
      );
      clauses.push(sql`(${join(orClauses, " OR ")})`);
    } else {
      //@ts-ignore
      clauses.push(formatWhereField(key, value));
    }
  });

  return clauses;
}

export function formatWhere(where?: Where): Sql {
  if (!where || Object.keys(where).length === 0) return sql``;

  const andClauses: Sql[] = [];
  const orGroups: Sql[] = [];

  // Process AND conditions
  if (where.AND) {
    //@ts-ignore
    where.AND.forEach((condition) => {
      andClauses.push(...formatClauses(condition));
    });
  }

  // Process OR conditions
  if (where.OR) {
    where.OR.forEach((condition) => {
      const orClauses = formatClauses(condition);
      orGroups.push(sql`(${join(orClauses, " AND ")})`);
    });
  }

  // Process direct conditions
  const directClauses = formatClauses(where);
  andClauses.push(...directClauses);

  // Build final WHERE clause
  const whereParts: Sql[] = [];

  if (andClauses.length > 0) {
    whereParts.push(join(andClauses, " AND "));
  }

  if (orGroups.length > 0) {
    const combinedOr = join(orGroups, " OR ");
    whereParts.push(
      andClauses.length > 0 ? sql`OR (${combinedOr})` : combinedOr
    );
  }

  return whereParts.length > 0 ? sql`WHERE ${join(whereParts, " ")}` : sql``;
}

export function formatColumns(columns?: string[]): Sql {
  if (!columns || columns.length === 0) return sql`*`;

  return sql`${raw(columns.join(", "))}`;
}

export function formatGroup(groupBy?: string[]): string {
  if (!groupBy || groupBy.length === 0) return "";
  return ` GROUP BY ${groupBy.join(", ")}`;
}

export function formatOrder(
  orderBy?: Order,
  driver: QueryBuilder["driver"] = "postgres"
): string {
  if (!orderBy || Object.keys(orderBy).length === 0) return "";

  const orders = Object.entries(orderBy).map(([key, value]) => {
    const column = sanitizeKey(key);

    // dynamically quote keys based on the database type
    const quoteChar = driver === "mysql" ? "`" : '"';
    return `${quoteChar}${column}${quoteChar} ${value}`;
  });

  return ` ORDER BY ${orders.join(", ")}`;
}

export function formatLimit(limit?: number | number[]): Sql {
  if (limit === undefined) return sql``;

  const limitArray = Array.isArray(limit) ? limit : [limit];

  if (limitArray.length === 0) return sql``;

  if (limitArray.length === 1) {
    return sql`LIMIT ${raw(limitArray[0].toString())}`;
  } else {
    return sql`LIMIT ${raw(limitArray[1].toString())} OFFSET ${raw(
      limitArray[0].toString()
    )}`;
  }
}

export function formatJoin(params?: Join[]): Sql {
  if (!Array.isArray(params) || params.length === 0) return sql``;

  const joinQueries = params.map((item) => {
    if (
      !item.table ||
      !item.conditions ||
      Object.keys(item.conditions).length === 0
    )
      return sql``;

    const columnValue = (value: WhereValue): string => {
      if (value == null) return "IS NULL";
      if (value instanceof Date) return `'${value.toISOString()}'`;
      if (typeof value === "string") {
        return value.includes(".") ? value : `'${value}'`;
      }
      return `${value}`;
    };

    const conditions = Object.entries(item.conditions).map(
      ([key, value]) => `${formatKey(key)} ${columnValue(value)}`
    );

    const conditionsSql = conditions.join(" AND ");

    return sql`${raw(item.type || "LEFT")} JOIN ${raw(item.table)} ON ${raw(
      conditionsSql
    )}`;
  });

  // Join all the join clauses together
  return sql`${join(joinQueries, " ")}`;
}

function formatKey(key: string): string {
  const sanitizedKey = sanitizeKey(key);

  if (key.includes(">=")) return `${sanitizedKey} >= `;
  if (key.includes("<=")) return `${sanitizedKey} <= `;
  if (key.includes("!")) return `${sanitizedKey} != `;
  if (key.includes("<")) return `${sanitizedKey} < `;
  if (key.includes(">")) return `${sanitizedKey} > `;
  return `${sanitizedKey} = `;
}
