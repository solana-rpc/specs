# signatureSubscribe

Pass a [transaction identifier](../../schemas/TransactionLookupInput.yaml)
in `signature` to watch the transaction's status. The request returns a
numeric subscription id. The server sends `signatureNotification` messages
on the same WebSocket connection.

## Notification wire format

The notification uses JSON-RPC 2.0 with `params.result` as the payload declared in the paired YAML and `params.subscription` as the id returned by this method.

## Semantics

Use the first signature through v1. For v2, the padded base58 index key
and the hex ID watch the same transaction and use the same notification
payloads.

Subscriptions are scoped to the WebSocket connection. Closing the connection cancels them. The reference handler deduplicates compatible active subscriptions and rejects new subscriptions when the node limit is reached.

## Implementation notes

[**Agave**](../../implementations/agave.md) implements this method in the [pinned PubSub trait](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc_pubsub.rs#L138).

[**Richat**](../../implementations/richat.md) provides partial support. It does not emit the optional early `receivedSignature` notification.
