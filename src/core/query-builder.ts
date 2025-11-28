import { cache } from "../lib/cache.js";
import { QueryBuildError } from "../lib/error.js";
import {
  formatColumns,
  formatGroup,
  formatJoin,
  formatLimit,
  formatOrder,
  formatWhere,
} from "../lib/formatters.js";
import { raw, Sql, sql } from "../lib/prisma.js";
import {
  getUnsafeQuery,
  validateLimit,
  validatePage,
  validateQueryBuilder,
  validateTable,
} from "../lib/utils.js";
import type {
  InternalQueryBuilder,
  PaginatedResult,
  PaginationOptions,
  QueryBuilder,
  QueryBuilderResult,
} from "../types.js";

export function queryBuilder(condition: QueryBuilder): QueryBuilderResult {
  try {
    validateQueryBuilder(condition);

    const {
      prisma,
      driver = "postgres",
      table,
      select,
      where,
      join,
      groupBy,
      orderBy,
      limit,

      pagination: { defaultPageSize = 25, maxPageSize = 100 } = {},
      logQueries = false,
      throwOnEmpty = false,
      enableCache = false,
      cacheTtl = 60,
      queryTimeout = 0,
    } = condition as InternalQueryBuilder;

    // Store the db instance
    const dbInstance = prisma;

    const whereClause = formatWhere(where);
    const joinClause = formatJoin(join);

    const dbTable = table ? sql` FROM ${raw(table)}` : sql``;

    const subQuery = sql`
          SELECT ${formatColumns(select)}
          ${dbTable}
          ${formatJoin(join)}
          ${formatWhere(where)}
          ${raw(formatGroup(groupBy))}
          ${raw(formatOrder(orderBy, driver))}
        `;

    const query = sql`${subQuery}${formatLimit(limit)}`;

    // Generate a cache key based on the query
    function getCacheKey(suffix = "") {
      const { prisma: _, ...cacheableCondition } = condition;
      return JSON.stringify({
        ...cacheableCondition,
        _suffix: suffix,
      });
    }

    // Wrap query execution with timeout and caching
    async function executeQuery(query: Sql, cacheKeySuffix = "") {
      if (!dbInstance) {
        throw new QueryBuildError(
          "Database instance is required for direct execution"
        );
      }

      const cacheKey = enableCache ? getCacheKey(cacheKeySuffix) : null;

      // Try to get from cache
      if (enableCache && cacheKey) {
        const cached = cache.get(cacheKey);

        if (cached) {
          if (logQueries) console.log("[Cache] Cache hit for query");
          return cached;
        }
      }

      // Execute with timeout if specified
      let timeoutId: NodeJS.Timeout | null = null;
      try {
        const queryPromise = dbInstance.$queryRaw(query);

        if (queryTimeout > 0) {
          const timeoutPromise = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
              reject(new Error(`Query timed out after ${queryTimeout}ms`));
            }, queryTimeout);
          });

          const result = await Promise.race([queryPromise, timeoutPromise]);

          // Cache the result if enabled
          if (enableCache && cacheKey) {
            cache.set(cacheKey, result, cacheTtl);
          }

          return result;
        }

        const result = await queryPromise;

        // Cache the result if enabled
        if (enableCache && cacheKey) {
          cache.set(cacheKey, result, cacheTtl);
        }

        return result;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    // 1. First, define the execute function
    const execute = () => {
      const result = executeQuery(query) as Promise<any> & {
        paginate: (options: PaginationOptions) => Promise<PaginatedResult>;
      };

      // Add paginate method to the result promise
      result.paginate = (options: PaginationOptions) => {
        return executeWithPagination.paginate({ ...options });
      };

      return result;
    };

    // 2. Create a new function that has the paginate method
    const executeWithPagination = Object.assign(execute, {
      async paginate(options: PaginationOptions): Promise<PaginatedResult> {
        const page = Math.max(1, options.page || 1);
        let limit = defaultPageSize;

        if (options.limit) {
          limit = Math.min(options.limit, maxPageSize);
        }

        if (logQueries) {
          console.log(`[Query] Page: ${page}, Limit: ${limit}`);
        }
        const offset = (page - 1) * limit;

        validateTable(table);
        validatePage(page);
        validateLimit(limit);

        // Extract the main table name and primary key (assuming 'id' as the default primary key)
        const tableName = table ? table.split(" ")[0] : "";
        const tableAlias =
          table && table.includes(" ") ? table.split(" ")[1] : tableName;

        // Build the count query with DISTINCT on the main table's primary key
        const countQuery = sql`
          SELECT COUNT(DISTINCT ${raw(
            tableAlias || tableName || "id"
          )}) as total
          ${dbTable}
          ${joinClause}
          ${whereClause}
        `;

        // Build the paginated query
        const paginatedQuery = sql`
           ${subQuery}
          LIMIT ${limit}
          OFFSET ${offset}
        `;

        const [data, countResult] = await Promise.all([
          executeQuery(paginatedQuery, `data-${page}`),
          executeQuery(countQuery, `count-${page}`),
        ]);

        if (throwOnEmpty && data.length === 0) {
          throw new QueryBuildError("No results found");
        }

        const total = Number(countResult[0]?.total) || 0;
        const pageCount = Math.ceil(total / limit);
        const isFirstPage = page === 1;
        const isLastPage = page >= pageCount;
        const currentPage = Math.min(page, Math.max(1, pageCount));
        const previousPage = currentPage > 1 ? currentPage - 1 : null;
        const nextPage = !isLastPage ? currentPage + 1 : null;
        const numberStarts = total > 0 ? (currentPage - 1) * limit + 1 : 0;

        const meta = {
          isFirstPage,
          isLastPage,
          currentPage,
          previousPage,
          nextPage,
          pageCount: Math.max(1, pageCount),
          totalCount: total,
          numberStarts,
          limit,
          page,
        };

        return [data, meta];
      },
    });

    return {
      raw: query,
      exec: executeWithPagination,
      toSQL: () => query.sql,
      toParams: () => query.values,
      get $unsafeQuery() {
        return getUnsafeQuery(query, {
          groupBy: condition.groupBy,
          orderBy: condition.orderBy,
          limit: condition.limit,
          driver: condition.driver,
        });
      },
    };
  } catch (error: any) {
    throw new QueryBuildError(`Query build failed: ${error.message}`);
  }
}
