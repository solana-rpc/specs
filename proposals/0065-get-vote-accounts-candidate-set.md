---
number: 0065
title: Define which vote accounts getVoteAccounts returns
authors: [pumpkin-sol]
status: draft
created: 2026-12-11
reference-implementations: [https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L1160-L1251]
---

# Define which vote accounts getVoteAccounts returns

## Summary

`getVoteAccounts` specifies how a vote account is classed as current or delinquent, but not which vote accounts are considered in the first place. Define that: every vote account in the bank is considered, whether or not it is in the epoch's voting set, and `epochVoteAccount` reports membership in that set. Add `Semantics` and `Errors` sections to the method.

## Motivation

Since Alpenglow, the validators that vote in an epoch are no longer every staked vote account. An account has to be admitted under the Validator Admission Ticket rules (SIMD-0357). A server can therefore answer from the bank's full vote-account table or from the epoch's voting set, and the specification does not say which. Agave answers from the full table. The implementation in progress on Firedancer's [`firedancer-geo-aware-lsched` branch](https://github.com/firedancer-io/firedancer/blob/36e9213dbe5b3da7bcd4fb958e6b0358c7e7d7df/src/discof/rpc/fd_rpc_tile.c#L3310-L3431) answers from the voting sets of the current and next epoch.

The two answers differ for a vote account that holds active stake but is outside the voting set. Agave returns it as delinquent. A voting-set answer omits it, so stake that is earning nothing is not reported at all, and clients that read this method cannot tell the account from one that does not exist. Nothing is lost the other way: a client that wants only the voting set filters on `epochVoteAccount`.

## Specification

In `methods/http/getVoteAccounts.md`, add a `Semantics` section:

1. The candidates are every account owned by the Vote program that holds lamports and contains an initialized vote state, read from the bank selected by `commitment`. Stake and voting-set membership do not affect candidacy.
2. A candidate is current when `lastVote` is greater than the reference slot minus `delinquentSlotDistance`, or greater than zero when the reference slot is below that distance. Otherwise it is delinquent.
3. Every current candidate is returned. A delinquent candidate is returned when `activatedStake` is greater than zero or `keepUnstakedDelinquents` is true. An implementation MUST NOT omit an account for being outside the epoch's voting set.
4. `votePubkey` narrows the candidates to one account. A valid public key that names no candidate yields two empty arrays.

Add an `Errors` section: an invalid `votePubkey` or a configuration value of the wrong type or range returns `InvalidParams` (-32602).

In `schemas/VoteAccountInfo.yaml`, describe `activatedStake`, `epochVoteAccount`, `lastVote` and `rootSlot`. In `methods/http/getVoteAccounts.yaml`, add an example of a staked account outside the voting set.

## Return-type impact

None. No field is added, removed or retyped.

## Compatibility

Agave conforms; this is its behaviour at the pinned revision. Cloudbreak's documented deviations are unchanged. Superbank does not serve the method. The change is not breaking for clients of conforming servers. A server that answered from the voting set would start returning the accounts outside it, marked `epochVoteAccount: false`.

## Reference implementation

- [Agave processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L1160-L1251)

## Security considerations

An unfiltered request with `keepUnstakedDelinquents: true` returns every vote account on the cluster, several thousand entries on mainnet-beta. Implementations should apply their usual response-size and rate limits. The method exposes no data that is not already public on chain.
