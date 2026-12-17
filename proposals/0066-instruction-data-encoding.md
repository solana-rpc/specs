---
number: 0066
title: Opt in to base64 instruction data in getBlock and getTransaction
authors: [sam0x17]
status: draft
created: 2026-12-14
reference-implementations: [https://github.com/anza-xyz/agave/pull/17421]
---

# Opt in to base64 instruction data in getBlock and getTransaction

## Summary

Clients can request `instructionDataEncoding: "base64"` and keep the JSON
transaction structure. The default stays the same.

## Motivation

[Large instructions make getBlock expensive](https://github.com/anza-xyz/agave/issues/17381)
because the server converts each instruction's bytes to base58. Selecting
`encoding: "base64"` today gives the client a serialized transaction to
decode. Indexers that want account keys, parsed instructions and metadata
should be able to keep those fields and skip the base58 conversion.

Changing `data` for everyone would break clients that expect a string.
The tag lets an indexer decode stored responses without the original
request. For example, `"1111"` decodes to four zero bytes in base58, while
`["1111", "base64"]` decodes to `d7 5d 75`.

## Specification

Add `instructionDataEncoding` to the config object of
[getBlock](../methods/http/getBlock.md#instruction-data-encoding) and
[getTransaction](../methods/http/getTransaction.md#instruction-data-encoding).
The values are `base58` (default) and `base64`. Servers MUST reject other
values with `InvalidParams` (-32602).

For `json` (the default) and `jsonParsed`, servers MUST use
the requested encoding for every compiled or partially decoded instruction
in the message and in `meta.innerInstructions`. This applies equally to
recent and archived transactions. Fully parsed instructions keep their
program-specific representation.

Servers MUST ignore a valid option for binary transaction encodings and for
`getBlock` detail levels other than `full`. No other method changes.

## Return-type impact

| `instructionDataEncoding` | `data` for the bytes `01 02` |
| --- | --- |
| omitted or `"base58"` | `"5T"` |
| `"base64"` | `["AQI=", "base64"]` |

The second form uses standard [RFC 4648 base64](https://www.rfc-editor.org/rfc/rfc4648#section-4)
with padding. Empty data is `""` or `["", "base64"]` respectively.
Signatures, addresses, logs and return data keep their existing formats.

## Compatibility

Existing requests keep their current results. Clients reading mixed history
should distinguish the two forms by JSON type. The Agave revision pinned in
this repo ignores the new field and returns a string even when the client
asks for base64. Superbank rejects unknown fields. Cloudbreak does not
serve either method. Clients should confirm endpoint support before
assuming that a successful request guarantees a tuple.

## Reference implementation

[Agave #17421](https://github.com/anza-xyz/agave/pull/17421) implements
the option for both methods. It builds on the Rust reader in
[Agave #17393](https://github.com/anza-xyz/agave/pull/17393), which
accepts both forms.

## Security considerations

The request selects how the server encodes bytes already in the result.
It does not grant access to additional data or change transaction size
limits. Providers that cache JSON responses need to distinguish these
requests in their cache keys. Otherwise a client expecting strings could
receive a cached response containing tuples.
