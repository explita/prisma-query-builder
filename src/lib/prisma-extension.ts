import { Prisma } from "@prisma/client/extension";
import { queryBuilder } from "../core/query-builder.js";
import type {
  GlobalConfig,
  InternalQueryBuilder,
  QueryBuilder,
} from "../types.js";

export function queryBuilderExtension(globalConfig: GlobalConfig = {}) {
  return Prisma.defineExtension({
    name: "queryBuilder",
    client: {
      queryBuilder(config: Omit<QueryBuilder, "prisma">) {
        const { pagination, ...restConfig } = globalConfig;

        return queryBuilder({
          ...restConfig,
          ...config,
          pagination,
          prisma: this,
        } as InternalQueryBuilder);
      },
    },
  });
}

// declare module "@prisma/client" {
//   interface PrismaClient {
//     queryBuilder: (config: Omit<QueryBuilder, "prisma">) => QueryBuilderResult;
//   }
// }
