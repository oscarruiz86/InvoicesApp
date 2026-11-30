# Design

## Context

The protected HTTP client applies a five-second default timeout to requests. Offline invoice-sync routes include image staging, a durable submission record, server-side assignment checks, invoice persistence, and confirmation. These operations currently use the same client timeout as ordinary API reads.

## Goals / Non-Goals

**Goals:** Give invoice-sync API requests up to 30 seconds before the browser client aborts them, without changing other API timeouts or idempotency behavior.

**Non-Goals:** Change backend validation, speed up server processing, or guarantee completion if the backend or an upstream proxy has a shorter timeout.

## Decisions

- Select the timeout by the validated `invoice-sync/` route in the protected HTTP client. A route-scoped default covers submit, retry/reconciliation, history, conflict, and image requests while leaving ordinary invoice and unrelated API routes on the global default.
- Use 30 seconds as a bounded client wait. Raising the client timeout does not optimize slow backend stages; stage timing remains necessary if requests approach the new limit.
- Keep the existing idempotency key unchanged when an operation is retried because the server may finish after the client gives up waiting.

## Risks / Trade-offs

- A slow or stuck request can occupy the client for up to 30 seconds → retain a finite timeout and surface the existing retryable error behavior.
- The server or proxy can still terminate the request sooner → compare backend stage durations and infrastructure limits if the client still receives cancellations.

## Migration Plan

No data migration or API contract change is required. Rollback by restoring the default timeout for invoice-sync routes.
