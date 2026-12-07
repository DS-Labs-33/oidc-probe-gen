# DClub Frontend Architecture

This storefront uses a lightweight Clean Architecture structure. The current data source is dummy JSON, but pages are isolated from that detail so it can later use the DClub REST API or GraphQL with minimal page changes.

## Major Folders

- `apps/web/src/app`: Next.js App Router route entries. Pages compose content and call services.
- `apps/web/src/components`: App-specific reusable UI composed from `@dclub/ui`.
- `apps/web/src/layouts`: Shared page shells such as public, auth, admin, minimal, and error layouts.
- `apps/web/src/providers`: Root provider composition for feature state.
- `apps/web/src/routes`: Central route definitions and route groups.
- `apps/web/src/config`: Storefront configuration and page copy.
- `apps/web/src/api`: Central future API client and endpoint map.
- `apps/web/src/repositories`: Data access contracts and current dummy implementations.
- `apps/web/src/services`: Business/application services.
- `apps/web/src/store`: Feature-scoped global state.
- `apps/web/src/lib`: Cross-cutting utilities for logging, validation, and error mapping.
- `packages/ui`: Design-system components. This package remains data-source agnostic.
- `packages/types`: Shared domain contracts.

## Data Flow

```mermaid
flowchart LR
  Page["Next page or feature component"] --> Service["Service"]
  Service --> Repository["Repository interface"]
  Repository --> DataSource["Current dummy JSON data source"]
  Repository -. future .-> Rest["REST adapter"]
  Repository -. future .-> GraphQL["GraphQL adapter"]
```

The UI never imports `apps/web/src/data/dummy.ts`. That file is only the local data source behind repository implementations.

## Dependency Direction

Allowed:

- Pages may import components, hooks, services, config, and routes.
- Services may import repositories, config, and domain types.
- Repositories may import data sources or API clients.
- Store providers may import domain types and services only at state boundaries.
- Design-system UI may import only UI concerns and generic utilities.

Not allowed:

- Pages importing dummy data.
- UI components importing repositories.
- Repositories importing React components.
- Business rules living inside visual components.
- Route strings duplicated in pages.
- Backend-specific SDK imports outside repository adapters.

## Adding a Feature

1. Add or extend domain types in `packages/types`.
2. Add validation schemas or helpers in `apps/web/src/lib/validation` or `packages/schema`.
3. Add route definitions in `apps/web/src/routes`.
4. Add feature copy/config in `apps/web/src/config`.
5. Add repository contracts and data-source adapters in `apps/web/src/repositories`.
6. Add business behavior in `apps/web/src/services`.
7. Add feature state in `apps/web/src/store` only when state is shared across routes.
8. Build pages from services and reusable components.

## Replacing Dummy JSON

Create a new repository adapter with the same repository interface, such as `restProductRepository` or `graphqlProductRepository`.

Then change service composition from:

```ts
export const productService = createProductService(dummyProductRepository);
```

to the new adapter. Page code should not change.

## Naming Conventions

- Services: `product-service.ts`, `cart-service.ts`
- Repositories: `product-repository.ts`
- Providers: `app-providers.tsx`
- Stores: `feature-store.tsx`
- Route builders: `routes.public.product(productId)`
- Page CSS modules: `page.module.css`

## Error, Loading, Forms, and Logging

Use `AppError` and `toFriendlyError` for user-facing error mapping. Use shared feedback components from `apps/web/src/components/feedback`, form primitives from `apps/web/src/components/forms`, validators from `apps/web/src/lib/validation`, and `logger` from `apps/web/src/lib/logger`.
