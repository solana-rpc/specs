# getVoteAccounts

Returns validator vote accounts divided into current and delinquent sets.

## Parameters

The optional configuration selects commitment, filters to one vote-account pubkey, controls whether unstaked delinquent accounts are retained, and changes the delinquent slot distance. The default delinquent distance is 128 slots.

## Result

The result contains `current` and `delinquent` arrays. Each entry reports the vote and node pubkeys, active stake, commission, current-epoch membership, up to five recent epoch-credit tuples, last voted slot, and root slot. `inflationRewardsCommissionBps` is optional for compatibility with nodes that predate basis-point commission reporting.

Each epoch-credit tuple is `[epoch, credits, previousCredits]`. A vote account is delinquent when its last vote is at least the configured distance behind the reference slot. Unstaked delinquent accounts are omitted unless requested.

## Semantics

- **Reference bank.** Every value is read from the bank selected by `commitment`. The reference slot is that bank's slot.
- **Every vote account is a candidate.** The candidates are all accounts owned by the Vote program that hold lamports and contain an initialized vote state. Candidacy does not depend on stake, and it does not depend on membership in the epoch's voting set: a vote account that was not admitted under the Validator Admission Ticket rules (SIMD-0357) is still a candidate.
- **Current or delinquent.** With `d` the delinquent slot distance, a candidate is current when its `lastVote` is greater than the reference slot minus `d`, and delinquent otherwise. When the reference slot is less than `d`, a candidate is current when its `lastVote` is greater than zero. Stake is not part of this test.
- **Unstaked delinquents are dropped by default.** Every current candidate is returned. A delinquent candidate is returned when its `activatedStake` is greater than zero, or when `keepUnstakedDelinquents` is true.
- **Nothing else removes an account.** An implementation MUST NOT omit an account because it is outside the epoch's voting set. That membership is reported in `epochVoteAccount`, and a client that wants only the voting set filters on it.
- **`votePubkey` narrows the candidates to one account.** A valid public key that names no candidate yields two empty arrays.
- The order of entries within each array is unspecified.

## Errors

A `votePubkey` that is not a valid base58 public key, or a configuration value of the wrong type or range, returns `InvalidParams` (-32602). A valid `votePubkey` that names no vote account is not an error: the result has empty `current` and `delinquent` arrays.

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3011-L3018) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L1160-L1251). The candidates are the bank's stakes cache (`Bank::vote_accounts`); `epochVoteAccount` is membership in `Bank::epoch_vote_accounts` for the bank's epoch.
- [**Cloudbreak**](../../implementations/cloudbreak.md) requires both Vote and Stake programs in its index. It returns -32602 when the method is disabled and NodeUnhealthy (-32005) while the first stake snapshot is not ready. It accepts but ignores `commitment` and always derives the reference slot from finalized indexed state.
