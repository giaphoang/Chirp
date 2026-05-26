# Error Handling And Observability

## What Changed

- Added a unified API error taxonomy in `apps/api/src/grpc/errors.ts`
- Added request-scoped context via `AsyncLocalStorage` in `apps/api/src/observability/request-context.ts`
- Added structured JSON logging in `apps/api/src/observability/logger.ts`
- Wrapped every gRPC service in `apps/api/src/grpc/service-wrapper.ts`
- Updated gRPC server registration to use the wrapper in `apps/api/src/grpc/server.ts`
- Updated auth middleware to throw typed auth/authz errors and record authenticated user context
- Updated handlers to preserve existing mutation response envelopes while routing uncaught read/auth failures through typed gRPC errors
- Updated client gRPC helpers to capture `x-trace-id` from response metadata/trailers and preserve it on thrown RPC errors

## Error Taxonomy

The server now normalizes application errors into a small taxonomy:

- `UNAUTHENTICATED`
  Used for missing or invalid session state
- `PERMISSION_DENIED`
  Used for role/ownership/banned-user authorization failures
- `ALREADY_EXISTS`
  Used for uniqueness conflicts
- `NOT_FOUND`
  Used for missing resources
- `INVALID_ARGUMENT`
  Used for validation errors
- `FAILED_PRECONDITION`
  Reserved for explicit precondition failures
- `INTERNAL`
  Fallback for unexpected failures

These are converted to `RpcError` centrally instead of leaking plain `Error` inconsistently from handlers.

## Trace IDs

Each gRPC request now gets a unique `x-trace-id`:

- generated once per request in the service wrapper
- stored in request context for downstream logging
- returned to the client in response headers and trailers
- attached to gRPC error metadata on failure
- extracted by client-side gRPC helpers and preserved on thrown errors

## Logging

Every gRPC request now emits structured logs:

- `grpc.request.start`
- `grpc.request.finish`
- `grpc.request.error`

Logged fields include:

- `traceId`
- `service`
- `method`
- authenticated user context when available
- duration
- status code
- sanitized request payload
- summarized response shape

Sensitive fields like `password` and `sessionToken` are redacted before logging.

## Contract Preservation

Existing successful response payloads were not changed.

Mutation handlers that already returned envelope responses such as:

- `{ success: true/false, error?: string }`

still return the same shape.

The main behavioral change is on previously silent read-path failures. Several handlers had been masking auth/backend errors as fake defaults such as:

- `liked: false`
- `bookmarked: false`
- `count: 0`
- `posts: []`
- `notifications: []`

Those paths now surface typed gRPC failures with a trace ID for debugging instead of hiding the fault.

## Verification

- `pnpm --filter @chirp/api typecheck` passes

Known unrelated blockers still present in the workspace:

- some client typecheck failures outside this change set
- Vitest startup failure in this environment with `getaddrinfo ENOTFOUND localhost`
