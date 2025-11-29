# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2025-11-29

### Added

- More query operators
- Support for more postgres specific query operators
- Postgress specific query operators validation
- Support for multi keys in OR array

### Fixed

- Enhanced query key validation
- Type inference for where conditions
- Removed duplicate error messages
- Order By keys quotation and validation

## [0.1.0] - 2025-11-28

### Added

- Initial release of `@explita/prisma-query-builder`
- Type-safe SQL query builder for Prisma
- Support for complex queries with joins, where conditions, and pagination
- Global configuration options for query behavior
- Caching and timeout support
- Unsafe query generation for debugging
- Comprehensive TypeScript type definitions
- Prisma client extension support
- Query result caching with TTL
- Query timeout functionality
