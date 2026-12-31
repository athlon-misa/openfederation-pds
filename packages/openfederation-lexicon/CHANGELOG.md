# @open-federation/lexicon

## 0.12.0

### Minor Changes

- 4e21d94: `net.openfederation.admin.getServerSettings` and `updateServerSettings` (revision 5) return `identityDirectory`: the PLC directory this server registers new identities in (`registersIn`) and the directories it looks identities up in, in order (`readsFrom`).

## 0.11.0

### Minor Changes

- d266645: `net.openfederation.community.linkApplication` (revision 5) accepts `appType: "lemmy"`.
- 9d1016f: Sign-in for other apps (OpenID Connect provider, ADR-005): new `net.openfederation.oidc.createClient`, `listClients`, `getClientSetup`, `rotateClientSecret` and `deleteClient` (revision 1); `net.openfederation.admin.getServerSettings` and `updateServerSettings` (revision 4) list the setting `oidcProviderEnabled`.

## 0.10.0

### Minor Changes

- be409cd: "Community owners may create invite codes" setting: `net.openfederation.invite.create` (revision 4) returns the `CommunityOwnerInvitesOff` error when the server lets only admins create community invite codes; `net.openfederation.admin.getServerSettings` and `updateServerSettings` (revision 3) list the setting `communityOwnerInvites`.

## 0.9.0

### Minor Changes

- c145705: Device signing, phase 2 (#240): new procedure `net.openfederation.repo.prepareAction` (revision 1) prepares the write a method makes for the person (profile, contacts, forum, RSVPs, votes, objections) for the device to sign. `net.openfederation.repo.submitCommit` (revision 2) also finishes those: `commit` and `writes` become optional, `signed` and `result` are added, and the `ActionChanged` error. `net.openfederation.identity.signInAssert` (revision 3) takes `signOnDevice` and may return `unsignedDidToken` instead of `didToken`.
- 5c08a66: Import follow-ups (#403): new procedure `net.openfederation.forum.importBlob` (revision 1) stores an attachment of an imported message as a blob of the community's repository. `net.openfederation.forum.importBatch` (revision 2) takes `platform: "slack"`, `embeds` on posts and returns a `deleted` count. `net.openfederation.forum.post` and `forum.thread` (revision 4): `importedFrom.platform` knows `slack`. `net.openfederation.forum.deletePost` (revision 3) takes `community` to delete an imported post. `net.openfederation.invite.create` (revision 3) takes and returns `community` (community invite codes); `net.openfederation.invite.list` (revision 2) shows it. `net.openfederation.account.register` (revision 7) and `account.registerSelfCustody` (revision 4) return `community: { did, status }` when a community invite code was used.

## 0.8.0

### Minor Changes

- 2c933ca: Device signing (#240): new query `net.openfederation.account.getDeviceSigning` (revision 1): the installation policy, the account's custody mode and eligibility, whether device signing is on, the DID's `atproto` key as PLC names it now, this server's key, `state` (`off` / `on` / `resumable` / `switchedBack`) and the features that work while it is on.

### Patch Changes

- ed05fa2: Demo servers: `net.openfederation.server.getPublicConfig` (revision 7) describes `demo` — `{ enabled }`, and on a demo server (`DEMO_MODE`) `resetSchedule` (cron, UTC) and `nextResetAt`, when everything on it is next deleted.

## 0.7.0

### Minor Changes

- a6574cf: Membership records in the member's own repo (#385): new record `net.openfederation.community.membership` (`{ community, createdAt }`, rkey = the community's DID, revision 1). `community.join` returns `homeRecord` (revision 5), `community.leave` returns `homeRecord` (revision 3), and `community.update` returns `membershipRecords` when the community is private after the update (revision 5).

### Patch Changes

- 4bc4d39: Self-custody accounts moving in (#382): `com.atproto.server.createAccount` (revision 5) describes the rotation-key proof for `assisted` / `self` accounts and adds the `SigningKeyNotReserved` error; `com.atproto.repo.importRepo` (revision 3) describes the key accepted from before the move.

## 0.6.1

### Patch Changes

- 1b54804: Handle inputs take the full handle too (#411): descriptions of `net.openfederation.account.register` (revision 5), `account.registerSelfCustody` (revision 2) and `community.migrateIn` (revision 4).

## 0.6.0

### Minor Changes

- 22b6c94: Schemas for OpenFederation PDS 1.4.0: new wallet consent request methods (`requestConsent`, `getConsentRequest`, `approveConsentRequest`), new and newly declared errors across governance, identity, wallet and moderation methods, and query/procedure types corrected. See each schema's `revision`.

## 0.4.0

### Minor Changes

- 13cc1b5: Export generated TypeScript types for BFF consumers.

  `@open-federation/lexicon` now exports all `Net*Input`, `Net*Output`, and `Net*Error` types derived from the `net.openfederation.*` lexicon schemas. The PDS-internal maps (`LexiconInputMap`, `LexiconOutputMap`, `LexiconErrorMap`) are intentionally excluded.

  BFF consumers can now import authoritative types instead of hand-authoring them:

  ```ts
  import type { NetOpenfederationContactListOutput } from "@open-federation/lexicon";
  type Contact = NetOpenfederationContactListOutput["contacts"][number];
  ```

  `build:lexicon` now runs `lexicon:generate` as a prerequisite so the types file is always up-to-date with the JSON schemas before the package builds.

## 0.3.0

### Minor Changes

- f4fcee0: Sync schemas with `src/lexicon/` after the architecture review (issues #54–#60).

  ### Headline

  - **Extended:** `net.openfederation.community.get` output gains an optional `myMembership` field carrying the caller's Membership shape — `status`, `role`, `roleRkey`, `kind`, `tags`, `attributes`, `joinRequestStatus` (closes consumer N+1 calls; see #56). Schema revision bumped to 2; the field is optional, so existing readers keep working.

  ### Other lexicon updates absorbed in this bump

  Schemas touched by the typed-XRPC-errors work (#54) and related lifecycle / wallet / vault work — added or tightened declared error codes, `revision` bumps where shape changed:

  - Community: `join`, `update`, `updateMember`, `updateRole`, `revokeDelegation`, `setDelegation`, `setGovernanceModel`
  - Account: `register`, `getSecurityLevel`, `listSessions`
  - Admin: `deleteExportSchedule`, `importRepo`
  - Vault / Wallet: `vault.getCustodialSecret`, `wallet.finalizeTierChange`, `wallet.retrieveForUpgrade`, `wallet.sign`

  All changes are additive at the schema level; readers that ignore unknown fields and treat declared error codes as a closed-but-extensible set are unaffected.

  ### Why a republish was needed

  `packages/openfederation-lexicon/schemas/` is regenerated from `src/lexicon/` by `pnpm build:lexicon` and gitignored. The architecture-review commit (`cc3bfa6`) modified `src/lexicon/` but no changeset was added, so the release pipeline didn't ship the changes. This changeset corrects that.

  ### Consumer impact

  - `@grvty/api-client` consumers in `grvty-web` already read the `myMembership` field via the BFF — no consumer-side action required for that path.
  - SDK and React packages are unchanged (no source-dir commits since `0.2.0` / `0.1.1`); not bumping.

## 0.2.1

### Patch Changes

- 40177bb: Add `com.atproto.identity.resolveHandle` lexicon (closes #52).

  Standard AT Protocol method for handle → DID resolution. Query takes a single `handle` parameter, returns `{ did }`, or `HandleNotFound` if the handle isn't registered on the PDS.

  The OpenFederation PDS was previously missing this conformance endpoint, which blocked local-first bare-handle login flows in consumer apps and "did you mean …" UX. The new lexicon matches the upstream spec verbatim (https://atproto.com/specs/handle) — no OpenFederation-specific fields.

## 0.2.0

### Minor Changes

- c509f92: Semantic member classification and `updateMember` procedure (closes #50).

  ### What changed

  - **New:** `net.openfederation.community.updateMember` — partial update of member records, accepts any subset of `role`, `roleRkey`, `kind`, `tags`, `attributes`. Null clears an optional field.
  - **Removed:** `net.openfederation.community.updateMemberRole` — replaced by the more general `updateMember`. Consumers that called the old NSID (or imported `nsids.CommunityUpdateMemberRole`) must migrate.
  - **Extended:** `net.openfederation.community.listMembers` `#member` object gains optional `roleRkey`, `kind`, `tags`, `attributes`. The required fields remain `did`, `handle`, `role`, `joinedAt`, so existing readers keep working.
  - **Extended:** `net.openfederation.community.join` input gains optional `kind`, `tags`, `attributes` so semantic metadata can be set at join time.

  ### Why

  Consumers building community pages (clubs, charities, research collectives) need to distinguish _kinds_ of members — players vs. staff vs. fans — and attach kind-specific metadata without reinventing the taxonomy. These fields are identity-shaped; putting them at the lexicon layer lets them travel with the identity across PDSes.

  ### Consumer vocabulary, not PDS vocabulary

  The PDS does not validate `kind` strings or `attributes` shapes. It only enforces bounds:

  - `kind`: <= 64 chars
  - `tags`: <= 20 items, each <= 64 chars
  - `attributes`: <= 4096 bytes serialized

  Apps own the vocabulary per domain.

  ### Migration

  For clients that used `community.updateMemberRole`:

  ```diff
  - xrpc('net.openfederation.community.updateMemberRole', {
  + xrpc('net.openfederation.community.updateMember', {
      communityDid, memberDid, role: 'moderator',
    });
  ```

  The shape of the input for the `role`-only case is identical; just change the NSID.
