# logsSubscribe

WebSocket-only. Subscribe to transaction log messages. The request returns a numeric subscription id. Agave then sends `logsNotification` notifications on the same connection.

## Notification wire format

The notification uses JSON-RPC 2.0 with `params.result` as the payload declared in the paired YAML and `params.subscription` as the id returned by this method.

The `params.result.value.signature` field carries the
[transaction lookup key](../../schemas/TransactionLookupKey.yaml). Pass it unchanged to
`getTransaction`, `getSignatureStatuses` or `signatureSubscribe`.
ID lookup activation does not change the value of this field.

## Semantics

Subscriptions are scoped to the WebSocket connection. Closing the connection cancels them. The reference handler deduplicates compatible active subscriptions and rejects new subscriptions when the node limit is reached.

## Implementation notes

[**Agave**](../../implementations/agave.md) implements this method in the [pinned PubSub trait](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc_pubsub.rs#L112).

[**Richat**](../../implementations/richat.md) provides an alternative implementation.
