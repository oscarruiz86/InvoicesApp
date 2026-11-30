# Proposal

## Why

Offline invoice synchronization requests are aborted by the browser client after five seconds, even while the server is still processing the submission. This leaves valid offline records in a temporary failure state and forces avoidable retries.

## What Changes

- Allow invoice synchronization API requests more time to complete while retaining the existing timeout for unrelated API requests.
- Preserve the existing idempotency key behavior so a delayed response or retry cannot create a duplicate invoice.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `invoice-sync`: Offline synchronization requests must not be canceled by the client at the general five-second API timeout.

## Impact

- Frontend protected invoice-sync requests and the `invoice-sync` specification. No API payload or backend processing behavior changes.
