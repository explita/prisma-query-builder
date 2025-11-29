import type {
  WhereOperator,
  WhereValue,
  WhereCondition,
  WhereField,
  Where,
  Join,
  Order,
  QueryBuilder,
  DBDriver,
} from "../types.js";
import { QueryBuildError } from "./error.js";
import { join, raw, sql, Sql } from "./prisma.js";
import { isPostgresOperator, sanitizeKey } from "./utils.js";

function isWhereCondition(value: WhereField): value is WhereCondition {
  return (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Date) &&
    !Array.isArray(value)
  );
}

function parseWhereCondition(
  key: string,
  condition: WhereCondition,
  driver?: DBDriver
): Sql {
  const sanitizedKey = sanitizeKey(key);

  // Handle direct value (shorthand for eq)
  if ("value" in condition && condition.value !== undefined) {
    return formatOperatorCondition(sanitizedKey, "eq", condition.value, driver);
  }

  // Collect all operator conditions
  const conditions = Object.entries(condition)
    .filter(([op, val]) => op !== "value" && val !== undefined)
    .map(([operator, value]) =>
      formatOperatorCondition(
        sanitizedKey,
        operator as WhereOperator,
        //@ts-ignore
        value,
        driver
      )
    );

  if (conditions.length === 0) {
    throw new QueryBuildError(`No valid conditions found for key: ${key}`);
  }

  // If there's only one condition, return it directly
  if (conditions.length === 1) {
    return conditions[0];
  }

  // If there are multiple conditions, combine them with AND
  return sql`(${join(conditions, " AND ")})`;
}

function formatOperatorCondition(
  key: string,
  operator: WhereOperator,
  value: WhereValue,
  driver: DBDriver = "postgres"
): Sql {
  // Check for PostgreSQL-only operators
  //@ts-ignore
  if (isPostgresOperator(operator) && driver !== "postgres") {
    throw new QueryBuildError(
      `Operator '${operator}' is only supported in PostgreSQL`
    );
  }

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

    case "startsWith":
      return sql`${raw(key)} LIKE ${value + "%"}`;

    case "endsWith":
      return sql`${raw(key)} LIKE ${"%" + value}`;

    case "contains":
      return sql`${raw(key)} LIKE ${"%" + value + "%"}`;

    case "notLike":
      return sql`${raw(key)} NOT LIKE ${value}`;

    case "iLike":
      return sql`${raw(key)} ILIKE ${value}`;

    case "regexp":
      return sql`${raw(key)} ~ ${value}`;

    case "notIn":
      if (!Array.isArray(value)) {
        throw new QueryBuildError(
          `NOT IN operator requires an array for key: ${key}`
        );
      }
      if (value.length === 0) return raw("1 = 1"); // Empty NOT IN clause = true
      return sql`${raw(key)} NOT IN (${join(value)})`;

    case "btw":
      if (!Array.isArray(value) || value.length !== 2) {
        throw new QueryBuildError(
          `BETWEEN operator requires an array of two values for key: ${key}`
        );
      }
      return sql`${raw(key)} BETWEEN ${value[0]} AND ${value[1]}`;

    // PostgreSQL array operators
    case "contains": // @> (contains array)
      return sql`${raw(key)} @> ${value}::jsonb`;

    case "containedBy": // <@ (contained by array)
      return sql`${raw(key)} <@ ${value}::jsonb`;

    case "overlap": // && (overlap/intersection)
      return sql`${raw(key)} && ${value}::jsonb`;

    case "any": // ANY (array) or IN
      return sql`${raw(key)} = ANY(${value}::jsonb)`;

    // JSON operators
    case "jsonContains": // @> (JSON contains)
      return sql`${raw(key)} @> ${value}::jsonb`;

    case "jsonHasKey": // ? (has key)
      return sql`${raw(key)} ? ${value}`;

    case "jsonHasAnyKeys": // ?| (has any of the keys)
      if (!Array.isArray(value)) {
        throw new QueryBuildError(
          `jsonHasAnyKeys operator requires an array of keys for key: ${key}`
        );
      }
      return sql`${raw(key)} ?| ${value}`;

    case "jsonHasAllKeys": // ?& (has all keys)
      if (!Array.isArray(value)) {
        throw new QueryBuildError(
          `jsonHasAllKeys operator requires an array of keys for key: ${key}`
        );
      }
      return sql`${raw(key)} ?& ${value}`;

    default:
      throw new QueryBuildError(`Unsupported operator: ${operator}`);
  }
}

function formatWhereField(
  key: string,
  field: WhereField,
  driver?: DBDriver
): Sql {
  // Simple value (shorthand for equality)
  if (!isWhereCondition(field)) {
    return formatOperatorCondition(key, "eq", field, driver);
  }

  // Complex condition with operators
  return parseWhereCondition(key, field, driver);
}

export function formatClauses(where: Where, driver?: DBDriver): Sql[] {
  const clauses: Sql[] = [];

  Object.entries(where).forEach(([key, value]) => {
    if (value === undefined || value === null || key === "AND" || key === "OR")
      return;

    if (Array.isArray(value)) {
      // Handle array of conditions (OR implicit)
      const orClauses = value
        .filter((item) => item !== undefined && item !== null)
        .map((item) => formatWhereField(key, item, driver));
      if (orClauses.length > 0) {
        clauses.push(sql`(${join(orClauses, " OR ")})`);
      }
    } else if (typeof value === "object" && !(value instanceof Date)) {
      // Handle object conditions
      clauses.push(formatWhereField(key, value, driver));
    } else {
      // Handle direct values
      clauses.push(formatWhereField(key, value, driver));
    }
  });

  return clauses;
}

export function formatWhere(where?: Where, driver?: DBDriver): Sql {
  if (!where || Object.keys(where).length === 0) return sql``;

  const andClauses: Sql[] = [];
  const orGroups: Sql[] = [];

  // Process direct conditions (excluding OR/AND)
  const { OR, ...directWhere } = where;
  const directClauses = formatClauses(directWhere, driver);
  andClauses.push(...directClauses);

  // Process OR conditions
  if (OR && Array.isArray(OR)) {
    OR.forEach((condition) => {
      if (condition && typeof condition === "object") {
        const orClauses = formatClauses(condition, driver);
        if (orClauses.length > 0) {
          orGroups.push(sql`${join(orClauses, " AND ")}`);
        }
      }
    });
  }

  // Process AND conditions if needed
  // if (AND && Array.isArray(AND)) {
  //   AND.forEach((condition) => {
  //     if (condition && typeof condition === "object") {
  //       const andClausesGroup = formatClauses(condition, driver);
  //       if (andClausesGroup.length > 0) {
  //         andClauses.push(sql`(${join(andClausesGroup, " AND ")})`);
  //       }
  //     }
  //   });
  // }

  // Combine all conditions
  const allConditions: Sql[] = [];

  if (andClauses.length > 0) {
    allConditions.push(join(andClauses, " AND "));
  }

  if (orGroups.length > 0) {
    allConditions.push(sql`(${join(orGroups, " OR ")})`);
  }

  return allConditions.length > 0
    ? sql`WHERE ${join(allConditions, " AND ")}`
    : sql``;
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

    let col = `${quoteChar}${column}${quoteChar}`;

    if (column.includes(".")) {
      col = column
        .split(".")
        .map((item) => `${quoteChar}${item}${quoteChar}`)
        .join(".");
    }

    return `${col} ${value}`;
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
      //@ts-ignore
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
