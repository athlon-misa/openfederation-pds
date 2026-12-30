# API Endpoints

Reference index of all XRPC endpoints exposed by the PDS. Lexicon JSONs in `src/lexicon/` are the source of truth; this file is a navigable summary.

**Handles.** Every response gives a handle in full, as AT Protocol does: the name plus this server's handle domain (`HANDLE_SUFFIX`, listed in `describeServer` as `availableUserDomains`), the same name as the `at://` entry in the DID document's `alsoKnownAs` (#411). That includes the bootstrap admin, which has no PLC identity. A handle that is not one of this server's names is given as it is: an external account's own handle or its `plc-…` placeholder, or a member handle another server wrote into a record. Wherever a handle is an input, the short name and the full handle are both accepted; this server's domain is removed before the lookup, any other domain is not. The database, access tokens and audit entries keep the short name.

## ATProto Standard

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `com.atproto.server.createSession` | No | Login (returns access + refresh tokens) |
| POST | `com.atproto.server.reserveSigningKey` | No | Reserve a repo signing key to name in a PLC genesis op before creating an account (rate limit: create) |
| POST | `com.atproto.server.refreshSession` | Yes | Rotate refresh token (reuse detection) |
| GET  | `com.atproto.server.getSession` | Yes | Get current session info |
| POST | `com.atproto.server.deleteSession` | Yes | Logout / invalidate session |
| GET  | `com.atproto.server.getServiceAuth` | Yes | Mint short-lived ES256K JWT signed by the caller's atproto key for outbound cross-PDS auth. With device signing on (#240) refused (`DeviceSigningRequired`): the device mints the token itself (SDK `createServiceAuthToken`) |
| GET  | `com.atproto.identity.resolveHandle` | No | Standard AT Protocol handle → DID resolution. Accepts bare or suffixed handles; looks up users, falls back to communities. |
| GET  | `com.atproto.repo.getRecord` | No | Fetch a single record from a repo |
| POST | `com.atproto.repo.putRecord` | Yes | Write a record (real MST signed commit) |
| POST | `com.atproto.repo.createRecord` | Yes | Create a record with auto-generated TID rkey |
| POST | `com.atproto.repo.deleteRecord` | Yes | Delete a record (signed commit) |
| GET  | `com.atproto.repo.describeRepo` | No | Repo metadata and collections |
| GET  | `com.atproto.repo.listRecords` | No | Paginated record listing |
| GET  | `com.atproto.sync.getRepo` | No | Full repo as CAR stream (federation-critical) |
| GET  | `com.atproto.sync.getBlob` | No (taken-down accounts and private community repos gated like `getRepo`) | Raw blob bytes by `did` + `cid` (#82); `BlobNotFound` otherwise |
| POST | `com.atproto.admin.updateSubjectStatus` | Admin | Suspend/unsuspend or takedown/reverse-takedown a user by DID |
| GET  | `com.atproto.admin.getSubjectStatus` | Admin | Check takedown/deactivation status of an account by DID |
| POST | `net.openfederation.admin.takedown` | Admin | Take an account or community down, `standard` (owner export 30 days) or `hard` (no owner export, 90-day hold); changes tier or deadline of an existing takedown ([FAIR-USE.md](FAIR-USE.md)) |
| POST | `net.openfederation.admin.reverseTakedown` | Admin | Lift a takedown before its deletion date |
| GET  | `/takedown-export/:token` (`/blobs`, `/blob/:cid`) | Link | Owner's private download after a standard takedown: repository CAR, blob list, blobs |
| POST | `com.atproto.admin.deleteAccount` | Admin | Permanently delete a user account and all repo data |
| POST | `com.atproto.server.deactivateAccount` | Yes | User deactivates own account (self-service) |
| POST | `com.atproto.server.activateAccount` | Yes | User reactivates own account after deactivation |

## OpenFederation Account Management

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.account.register` | No | Register (invite required when `INVITE_REQUIRED`). `status` is `pending` until an admin approves, or `approved` at once under `ACCOUNT_APPROVAL=automatic`. With a community invite code (used even when no code is required) the response has `community: { did, status }`, `status` being `joined`, `pending` (a join request), `waitingForApproval` (joins when the account is approved) or `refused` (the community takes no members now); `registerSelfCustody` and OAuth sign-up do the same |
| GET  | `net.openfederation.account.listPending` | Admin/Mod | List pending registrations |
| POST | `net.openfederation.account.approve` | Admin/Mod | Approve a pending user |
| POST | `net.openfederation.account.reject` | Admin/Mod | Reject a pending user |
| GET  | `net.openfederation.account.list` | Admin/Mod | List all accounts with search/filter |
| GET  | `net.openfederation.account.export` | Self/Admin/Mod | Export user repo data as JSON (AT Protocol "free to go") |
| POST | `net.openfederation.account.updateRoles` | Admin | Add or remove PDS roles for a user |
| POST | `net.openfederation.account.updateProfile` | Yes | Update standard or custom profile collection |
| GET  | `net.openfederation.account.getProfile` | No | Get user profile (standard + custom collections) |
| POST | `net.openfederation.account.changePassword` | Yes | `{ currentPassword, newPassword }`; same lockout as login. Ends every session and OAuth grant and voids pending reset links; log in again. Audited |
| POST | `net.openfederation.account.resolveExternal` | No | "Sign in with ATProto" for accounts on other PDSes: `{ handle, codeChallenge? }` → `{ redirectUrl }` to the account's home authorization server. `ServiceUnavailable` (503) when external OAuth is off |
| POST | `net.openfederation.invite.create` | Admin/Mod; with `community`, a PDS admin, or its owner when `COMMUNITY_OWNER_INVITES` is on | Create an invite code; optional `maxUses`, `expiresAt`, `boundTo`, `note`, `count` (1–100 codes with the same settings, returned as `codes`) and `community` (a community invite code, below) |
| GET  | `net.openfederation.invite.list` | Admin/Mod | List invite codes with status filter; a community invite code shows its `community` |

**Community invite codes** (#403). `invite.create` with `community: <did>` makes codes that also join that community. A PDS admin may always make them. The community's owner (no PDS role needed) may when the server setting **"Community owners may create invite codes"** (`communityOwnerInvites`, `COMMUNITY_OWNER_INVITES`) is on, and otherwise gets `CommunityOwnerInvitesOff` (403); codes made while it was on keep working. A PDS moderator who does not own the community gets `NotFound`, as does anyone for a community they cannot see; a suspended, moved, arriving or taken-down community is refused. Used at sign-up, the code is claimed even when the PDS requires no code, and the account then joins the way `community.join` would: at once under an `open` join policy, as a pending join request under `approval`, and only once the account is approved (immediately under `ACCOUNT_APPROVAL=automatic`, else when an admin approves it). A community that stopped taking members since gets nothing; sign-up still succeeds. Audited: `invite.create` with the community as target and in `meta`; the join as `community.join` with `meta: { via: 'invite', result }`. When a community is deleted its unused codes expire. A community code is still a sign-up code: under `INVITE_REQUIRED` its holder can make an account here.

## Device signing (#240)

For `self` and `assisted` accounts, where `getPublicConfig` says `identity.deviceSigningAllowed`. The device holds the repo signing key and the DID's `atproto` key names it ([ADR-003](adr/ADR-003-custody-modes.md) decision 14), so commits this server signed would be refused everywhere. While device signing is on, the server never signs for the account: every method that would write into its repository, or sign with its key, answers `403 DeviceSigningRequired` when called directly. The device signs instead (`@open-federation/sdk/custody` does all of this):

- **Record writes** (`com.atproto.repo.createRecord` / `putRecord` / `deleteRecord` / `applyWrites`): `repo.prepareCommit`, then `repo.submitCommit`. A profile record written this way reaches community member lists as one written through `updateProfile` does.
- **Features that write on the person's behalf** (phase 2): `repo.prepareAction` with the method and its input, then `repo.submitCommit`. Methods: `account.updateProfile`; `forum.createThread`, `forum.createPost`, `forum.deletePost`; `calendar.rsvp`; `community.voteOnProposal`, `community.objectToProposal`; `contact.sendRequest`, `contact.respondToRequest`, `contact.removeContact`, `contact.withdrawRequest`, `contact.block`, `contact.unblock`. In a public community the device signs a commit into its own repo; in a private one (whose members' content is kept in the community's repo) it signs the record as its author (`authorSig`, over the record's CID). A delegated vote is cast by someone else, so a delegator with device signing is left out of a delegate's vote, as one without a repository is. Accepting a contact request from someone with device signing on writes the accepter's side and asks the requester to confirm: it appears as an incoming request from the accepter, which their device accepts like any other.
- **Service-auth tokens:** `com.atproto.server.getServiceAuth` refuses; the device mints the token itself (an AT Protocol service-auth JWT needs only the atproto key: SDK `createServiceAuthToken`).
- **SIWOF:** `identity.signInAssert` with `signOnDevice: true` makes every check and returns `unsignedDidToken` for the device to sign (see below). Without it, it refuses before the challenge is used.
- **Unavailable while it is on:** `identity.setExternalKey` / `deleteExternalKey` (refused, `DeviceSigningRequired`); the proof in `identity.getPrimaryWallet` (the binding is returned without `proof`); activity from communities on other servers in `activity.getUserTimeline` (the server would have to sign a token as the viewer to ask them, so those servers are reported unavailable). Moving a private community's existing content into its repository leaves a device-signing member's records where they are, and the membership records of a community that turns private stay in their repos, for their device to remove.

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.account.enableDeviceSigning` | Yes | Turn it on after the phrase-signed PLC update naming the device key. Refuses `DeviceSigningNotAllowed`, `CustodyModeNotSupported` (custodial), `AtprotoKeyNotDevice` (PLC still names a server key). Returns `{ deviceSigning, atprotoKey }`. Idempotent |
| POST | `net.openfederation.account.disableDeviceSigning` | Yes | Turn it off once PLC names this server's key again (`com.atproto.identity.getRecommendedDidCredentials`); else `AtprotoKeyNotServer`. Drops prepared commits. Idempotent |
| GET  | `net.openfederation.account.getDeviceSigning` | Yes | The setting as a client shows it: `allowed` (installation policy), `custodyMode`, `eligible`, `deviceSigning`, `since`, `recordedKey`, the DID's `atproto` key as PLC names it now (`atprotoKey`, `plcReadable`), `serverKey`, `state` (`off` / `on` / `resumable`: off here but PLC names a key that is not this server's, e.g. after cancelling a switch back, so `enableDeviceSigning` turns it on / `switchedBack`: on here but PLC names this server's key), and `features` (`[{ id, title, available }]`: what works while it is on, from `src/repo/device-signing-features.ts`). Changes nothing |
| POST | `net.openfederation.repo.prepareCommit` | Yes | `{ repo?, writes: [{ action: create \| update \| delete, collection, rkey?, value? }] }` (up to 200, the `applyWrites` shape; createRecord / putRecord / deleteRecord are one-write batches). Builds the commit on the current root without signing it. Returns `{ handle, did, rev, prevRoot, unsignedCommit (base64 DAG-CBOR without sig: sign exactly these bytes), newBlocks [{ cid, bytes }], writes [{ collection, rkey, uri, cid }], expiresAt }`. Own repo only; same collection rules as the generic writes. Expires after 5 minutes; at most 8 waiting per account (`TooManyPendingCommits`). Errors: `DeviceSigningOff`, `UseDedicatedEndpoint`, `RecordNotFound` |
| POST | `net.openfederation.repo.prepareAction` | Yes | `{ method, input }`: one of the methods listed above, with its input exactly as it would be sent to it. Runs the method (all its checks) up to the write it makes for the caller, changes nothing, and returns that for the device: `{ method, kind: 'commit', handle, expiresAt, commit (as prepareCommit returns it), writes [{ action, collection, rkey, record? }] }` (check the records and the new tree before signing `commit.unsignedCommit`); or `{ method, kind: 'authorSig', handle, expiresAt, authorSig: { repo, collection, rkey, record (with author, without authorSig), cid } }` (recompute the CID, sign its bytes); or `{ method, kind: 'none', result }` when the method finished without needing the device (rejecting a contact request, deleting a post kept in a community's repo). The method's own errors are returned as they are. Same expiry and limit as prepareCommit. Errors: `UnsupportedMethod`, `DeviceSigningOff`, `TooManyPendingCommits`, `InvalidRequest` |
| POST | `net.openfederation.repo.submitCommit` | Yes | `{ handle, sig }` (base64 compact 64-byte low-S ECDSA over `unsignedCommit`, or for `kind: 'authorSig'` over the bytes of `authorSig.cid`). Takes the prepared commit (once, only by the account that prepared it), reads the DID's current `atproto` key from PLC, verifies the signature, checks the root has not moved, then stores blocks, root and `records_index` in one transaction. Returns `{ commit: { cid, rev }, writes, signed: true }`. A `prepareAction` handle instead runs the method again with the same input and the device's commit (only on the root it was built on) or signed record in place, and returns `{ commit?, writes?, signed, result }`, `result` being the method's own answer; if the method no longer makes that write (the proposal closed, the vote was already cast) nothing is applied and the method's error is returned as it is. Errors: `UnknownCommit` (replayed or someone else's), `CommitExpired`, `InvalidSignature`, `RepoHeadMoved` (prepare again), `ActionChanged` (the method now wants another write: prepare again), `DeviceSigningOff` (also when PLC names this server's key again, which turns it off and emails the person), `UpstreamFailure` |

## OpenFederation Session Management

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| GET | `net.openfederation.account.listSessions` | Yes | List active sessions (admin can query by DID) |
| POST | `net.openfederation.account.revokeSession` | Yes | Revoke session by ID or revoke all |
| POST | `net.openfederation.account.requestPasswordReset` | No | Request password reset email |
| POST | `net.openfederation.account.confirmPasswordReset` | No | Confirm reset with token + new password |
| POST | `net.openfederation.account.reserveCustodyKey` | No | Reserve the rotation key this server will hold for an `assisted` account; returns `rotationKey` (did:key) to list second in the genesis operation (ADR-003) |
| POST | `net.openfederation.account.registerSelfCustody` | No | Register an `assisted` or `self` account whose genesis operation is already in PLC: `{ did, mode, handle, email, password, inviteCode? }`; same rules as `register`; refuses `InvalidGenesis`, `SigningKeyNotReserved`, `PdsKeyNotReserved`, `CustodyModeNotAllowed` (ADR-003) |
| POST | `net.openfederation.identity.prepareCustodyChange` | Yes + password | Prepare a custody mode change (ADR-003): returns the unsigned PLC update, its CID, `signer` (`pds` from custodial, `user` otherwise), `possessionText` (sign with both new keys) or `pdsRotationDidKey` (a key the server reserved for itself) |
| POST | `net.openfederation.identity.finalizeCustodyChange` | Yes + password | Finalize it: from custodial the server checks the possession proofs, signs, submits and reads back; otherwise checks the user's operation is the latest at PLC. Then stores or deletes its key shares, updates the mode, emails the account. Idempotent. Errors: `NotSubmitted`, `OperationMismatch`, `StateChanged`, `PossessionProofInvalid`, `PdsKeyNotReserved`, `UpstreamFailure` |
| POST | `net.openfederation.identity.recoverAssistedAccount` | Yes + password + identity verification | Recover an `assisted` account whose phrase is lost: without `operationCid` returns the planned update and `possessionText`; with it, the server signs (second-priority key) the update putting the new keys first, and emails the 72-hour cancel notice. One recovery per verification. Errors: `NotAssisted`, `VerificationRequired`, `PossessionProofInvalid`, `OperationMismatch` (ADR-003) |
| GET  | `net.openfederation.identity.verifyRecord` | No | Is a record hosted here person-signed (ADR-003, decision 11)? `uri` → `{ personSigned, reason?, ownerKey? }`; `reason`: `NotSigned`, `NoOwnerKey`, `CidMismatch`, `SignatureInvalid` |
| GET  | `net.openfederation.account.getSecurityLevel` | Yes | Recovery tier, security checklist, `pdsHoldsRotationKey`, `custodyMode` (`custodial` / `assisted` / `self`, ADR-003), `deviceSigning` and `deviceSigningKey` (#240) |
| POST | `net.openfederation.account.initiateRecovery` | No | Start identity recovery (email-based) |
| POST | `net.openfederation.account.completeRecovery` | No | Complete recovery with token + new password |

## OpenFederation Community Management

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.community.create` | Approved | Create a new community |
| GET  | `net.openfederation.community.get` | No | Get community details (auth optional for membership info) |
| GET  | `net.openfederation.community.listAll` | Yes | List public communities (or all for admin) |
| GET  | `net.openfederation.community.discover` | No | Public communities here and on the peers in `FEDERATION_PEERS`, deduplicated by DID (#41). Params `limit` (1–100, default 50), `cursor`, `q` (text filter on handle, name, description). Returns `communities[]` (`did`, `handle`, `displayName`, `description`, `memberCount`, `pdsUrl`, `webUrl?`: the hosting server's dashboard origin, community page at `{webUrl}/communities/{did}`, `source`: `local` / `peer`), `cursor` when there is more, and `peers[]` (`url`, `status`: `ok` / `failed`, `communityCount` or `error`: `Timeout`, `Unreachable`, `BlockedUrl`, `HttpError`, `InvalidResponse`, `ResponseTooLarge`). A failed peer never fails the request |
| GET  | `/.well-known/openfederation-communities.json` | No | This PDS's public communities for peers to fetch: `{ version: 1, pds: { url, hostname, webUrl? }, generatedAt, communities: [{ did, handle, displayName, description, memberCount, pdsUrl }] }`. Same filter as unauthenticated `listAll`, at most 1000 entries, descriptions cut to 300 characters; never includes what peers list |
| GET  | `net.openfederation.federation.listPeerCommunities` | No | **Deprecated: use `community.discover`.** Communities listed by the configured peers only (none hosted here), with peer health and `cachedAt`. Still served, not removed; the dashboard no longer calls it |
| GET  | `net.openfederation.federation.listPeers` | No | This PDS (`self: { hostname, serviceUrl }`) and the configured peers with their health |
| GET  | `net.openfederation.community.listMine` | Yes | List communities user belongs to |
| POST | `net.openfederation.community.update` | Owner | Update community settings. When the community is private after the update, also returns `membershipRecords: { removed, keptOnDevice, elsewhere }`: membership records naming it were removed from members' repos here (`removed`), except those signed on a member's device (`keptOnDevice`); `elsewhere` counts members whose repo is on another PDS, whose records cannot be removed from here (see [Membership records](#membership-records-in-the-members-repo)) |
| POST | `net.openfederation.community.join` | Approved | Join or request to join a community. Returns `status` and, when `joined` and the community is public, `homeRecord: { uri, collection, rkey, record, written }`: the membership record for the member's own repo (`written: false`: the member's home PDS or device writes it) |
| POST | `net.openfederation.community.leave` | Member | Leave a community. Returns `success` and `homeRecord: { collection, rkey, deleted }` (`deleted: false`: the member's home PDS or device deletes it, if it holds one) |
| POST | `net.openfederation.community.removeMember` | Owner/Admin | Remove (kick) a member |
| POST | `net.openfederation.community.delete` | Owner/Admin | Delete a community and all its data |
| GET  | `net.openfederation.community.listMembers` | Yes | List community members (members include `displayName` and `avatarUrl` from write-time projection) |
| GET  | `net.openfederation.community.verifyMembership` | No (private communities: members and admins) | Is `memberDid` a member of `communityDid`? `{ isMember, role? }`; for external apps (Mastodon, Matrix) |
| GET  | `net.openfederation.community.myCapabilities` | Yes | The caller's own standing: `{ isMember, isOwner, isAdmin, role?, permissions[] }`; `NotFound` for a private community the caller has no standing in |
| GET  | `net.openfederation.community.listJoinRequests` | Owner/Admin | List pending join requests |
| POST | `net.openfederation.community.resolveJoinRequest` | Owner/Admin | Approve or reject a join request |
| GET  | `net.openfederation.community.export` | Owner/Admin | Export community data as JSON archive |
| POST | `net.openfederation.community.suspend` | Admin | Suspend a community |
| POST | `net.openfederation.community.unsuspend` | Admin | Unsuspend a community |
| POST | `net.openfederation.community.takedown` | Admin | Standard takedown of a community: hidden, owner export link for 30 days, then deleted ([FAIR-USE.md](FAIR-USE.md)) |
| POST | `net.openfederation.community.updateMember` | Owner/Admin | Partial update of member record: role, kind, tags, attributes (any subset). Renamed from updateMemberRole to support semantic classification (#50). |
| POST | `net.openfederation.community.issueAttestation` | Owner/Mod | Issue a signed attestation for a member |
| POST | `net.openfederation.community.deleteAttestation` | Owner/Mod | Revoke an attestation (delete-as-revoke) |
| GET  | `net.openfederation.community.listAttestations` | No | List attestations by community/subject/type (items include `subjectDisplayName` and `subjectAvatarUrl`) |
| GET  | `net.openfederation.community.verifyAttestation` | No / see note | Verify an attestation exists (record existence = validity). Public attestations in public communities: anyone. Private attestations or private communities: members, the subject, viewing-grant holders (granted fields only) and admins; anyone else gets the answer for a missing attestation |
| POST | `net.openfederation.attestation.requestDisclosure` | Yes | Request disclosure of a private attestation (policy-based) |
| POST | `net.openfederation.attestation.createViewingGrant` | Yes | Create time-limited viewing grant (subject-only) for a private attestation or any attestation in a private community; the grantee can verify and redeem it |
| GET  | `net.openfederation.attestation.verifyCommitment` | Yes (standing) | Verify commitment hash without revealing content; members, the subject, viewing-grant holders and admins only, otherwise NotFound |

## OpenFederation Community Roles & Governance

Auth names the community permission the caller's role must grant (`requireCommunityPermission`); the owner has all of them.

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.community.createRole` | `community.role.write` | Create a custom role: `{ communityDid, name, description?, permissions[], attestationTypes? }` |
| POST | `net.openfederation.community.updateRole` | `community.role.write` | Change a role's name, description, permissions or attestation types |
| POST | `net.openfederation.community.deleteRole` | `community.role.write` | Delete a role; refused while members hold it |
| GET  | `net.openfederation.community.listRoles` | No (private communities: members and admins) | Roles with member counts |
| POST | `net.openfederation.community.setGovernanceModel` | `community.settings.write` | Switch between `benevolent-dictator`, `simple-majority` and `on-chain` (#198); leaving a model that requires a proposal needs one. `GovernanceDenied` otherwise |
| POST | `net.openfederation.community.createProposal` | `community.governance.write` | Propose a change to a protected collection: `{ communityDid, targetCollection, targetRkey?, action, proposedRecord }` |
| POST | `net.openfederation.community.amendProposal` | `community.governance.write` | Amend an open proposal (resets its votes) |
| POST | `net.openfederation.community.voteOnProposal` | `community.governance.write` | `{ communityDid, proposalRkey, vote: for \| against }`; counts delegated votes. The vote is a record in the voter's own repo |
| POST | `net.openfederation.community.objectToProposal` | `community.governance.write` | Object to a passed proposal inside its timelock window: `{ communityDid, proposalRkey, reason? }`, a record in the objector's repo. Errors include `ProposalNotPending`, `ObjectionWindowClosed`, `AlreadyObjected` |
| GET  | `net.openfederation.community.listProposals` | No (private communities: members and admins) | Proposals, filter by `status`, paginated |
| GET  | `net.openfederation.community.getProposal` | No (same) | One proposal by `rkey` |
| POST | `net.openfederation.community.setDelegation` | `community.governance.write` | Delegate your vote to another member (`delegateDid`) |
| POST | `net.openfederation.community.revokeDelegation` | Yes (the delegator) | Remove your delegation |
| GET  | `net.openfederation.community.getDelegation` | No (same) | A member's current delegation |

## OpenFederation Linked Applications (ActivityPub)

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.community.linkApplication` | Approved + `community.application.write` | Link an app instance: `{ communityDid, appType: mastodon \| lemmy \| matrix \| discourse \| custom, instanceUrl, displayName? }`; the community then has an ActivityPub actor at `/ap/actor/:did` |
| POST | `net.openfederation.community.unlinkApplication` | Approved + `community.application.delete` | Remove a linked app by `rkey` |
| GET  | `net.openfederation.community.listApplications` | No (private communities: members and admins) | Apps linked to a community |

## Sign-in for other apps (OpenID Connect, ADR-005)

Apps such as Mastodon and Lemmy sign people in through this server; setup in [OIDC.md](OIDC.md). Server setting `oidcProviderEnabled` (`OIDC_PROVIDER_ENABLED`, default off): off, every `/oidc` route is 404.

| Method | Path / NSID | Auth | Description |
|:---|:---|:---|:---|
| GET | `/oidc/.well-known/openid-configuration` | No | Discovery. Issuer `{PDS_SERVICE_URL}/oidc` |
| GET | `/oidc/jwks` | No | The RS256 signing key |
| GET | `/oidc/authorize` | No | Authorization request (`response_type=code`, `openid` required, PKCE `S256`). Unknown client or unregistered `redirect_uri`: an error page, never a redirect |
| POST | `/oidc/token` | Client secret (basic or post) | `grant_type=authorization_code` → `id_token`, `access_token` (10 min, userinfo only). Codes: one use, 60 s, bound to client, redirect URI and PKCE |
| GET/POST | `/oidc/userinfo` | Bearer access token | Claims: `sub` (DID), `did`, `did_slug`, `handle`, `preferred_username`, `name`; `email`, `email_verified` for accounts of this server with the `email` scope |
| GET/POST | `/oidc/end_session` | No | RP-initiated logout. No session is kept, so it redirects to `post_logout_redirect_uri` when that is on the same origin as one of the app's redirect URIs (app from `client_id` or a signed `id_token_hint`), else shows a signed-out page |
| POST | `net.openfederation.oidc.createClient` | Admin | `{ name, preset?: mastodon \| lemmy \| gotosocial \| generic, appUrl?, redirectUris?, scopes?, communityDid?, clientId? }` → `{ client, clientSecret, issuer, configuration }`; the secret is returned only here. Audited `oidc.client.create` |
| GET | `net.openfederation.oidc.listClients` | Admin | `{ enabled, issuer, clients }` |
| GET | `net.openfederation.oidc.getClientSetup` | Admin | `{ clientId }` → the app's configuration, secret as a placeholder |
| POST | `net.openfederation.oidc.rotateClientSecret` | Admin | `{ clientId }` → new `clientSecret`; the old one stops working. Audited |
| POST | `net.openfederation.oidc.deleteClient` | Admin | `{ clientId }`; its unfinished sign-ins go with it. Audited |

The sign-in pages (`/oidc/authorize/signin`, `identify`, `password`, `continue`) are for browsers. Accounts of other servers continue at their own server through `/oauth/external/callback`. Each completed sign-in is audited as `oidc.signIn`.

## OpenFederation Disclosure Proxy

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.disclosure.redeemGrant` | Yes | Redeem viewing grant (decrypt + watermark + re-encrypt) |
| GET  | `net.openfederation.disclosure.grantStatus` | Yes | Check grant status and access count |
| POST | `net.openfederation.disclosure.revokeGrant` | Yes | Revoke a viewing grant early (subject-only) |
| GET  | `net.openfederation.disclosure.auditLog` | Yes | View disclosure audit trail |

## OpenFederation Oracle Management

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.oracle.createCredential` | Admin | Create Oracle credential for a community |
| GET | `net.openfederation.oracle.listCredentials` | Admin | List Oracle credentials |
| POST | `net.openfederation.oracle.revokeCredential` | Admin | Revoke an Oracle credential |
| POST | `net.openfederation.oracle.submitProof` | Oracle | Submit governance proof for on-chain verification |

## OpenFederation Vault

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.vault.requestShareRelease` | Yes | Release vault share after identity verification |
| POST | `net.openfederation.vault.registerEscrow` | Yes | Register external escrow provider for Share 3 |
| POST | `net.openfederation.vault.exportRecoveryKey` | Yes | Export vault share for self-custody (elevated verification) |
| GET  | `net.openfederation.vault.auditLog` | Yes | View vault audit log entries |
| POST | `net.openfederation.vault.storeCustodialSecret` | Yes | Store opaque encrypted blob (e.g. wallet mnemonic) per chain; upsert |
| GET  | `net.openfederation.vault.getCustodialSecret` | Yes | Retrieve encrypted blob for a given chain |

## OpenFederation Identity Bridge

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.identity.setExternalKey` | Yes | Store an external public key (Ed25519, X25519, secp256k1, P256) |
| GET  | `net.openfederation.identity.listExternalKeys` | No | List external keys for a DID (bridge-readable) |
| GET  | `net.openfederation.identity.getExternalKey` | No | Get a specific external key by DID + rkey |
| POST | `net.openfederation.identity.deleteExternalKey` | Yes | Delete an external key (revocation) |
| GET  | `net.openfederation.identity.resolveByKey` | No | Reverse lookup: find ATProto DID by external public key |
| GET  | `net.openfederation.identity.getWalletLinkChallenge` | Yes | Generate challenge for wallet linking |
| POST | `net.openfederation.identity.linkWallet` | Yes | Link wallet with signed challenge |
| POST | `net.openfederation.identity.unlinkWallet` | Yes | Unlink a wallet by label |
| GET  | `net.openfederation.identity.listWalletLinks` | Yes | List user's linked wallets |
| GET  | `net.openfederation.identity.resolveWallet` | No | Reverse lookup: find ATProto DID by wallet address |
| POST | `net.openfederation.identity.signInChallenge` | Yes | Issue a canonical CAIP-122 message for SIWOF (dApp scoped by audience, 5-min TTL) |
| POST | `net.openfederation.identity.signInAssert` | Yes | Verify wallet signature + mint didToken (atproto-signed JWT) + walletProof; both are offline-verifiable by dApps. With device signing on (#240, revision 3) pass `signOnDevice: true`: every check runs as usual (the challenge is used up) and the answer carries `unsignedDidToken` (base64url `header.payload`) instead of `didToken`; the device checks the claims against the message, signs those bytes and appends `.` + base64url(signature) (SDK `deviceSignInAssert`). Without `signOnDevice` such an account is refused (`DeviceSigningRequired`) before the challenge is used |
| GET  | `net.openfederation.identity.getPrimaryWallet` | No | Public DID→wallet resolver; returns `{did, walletAddress, custodyTier, proof?}` where `proof` is a service-auth JWT. No `proof` for an account with device signing on (#240): it would have to be signed with the device's key |
| GET  | `net.openfederation.identity.listWalletsPublic` | No | All active wallet links for a DID (public fields only, primaries first) |
| POST | `net.openfederation.identity.setPrimaryWallet` | Yes | Mark one of caller's wallets as primary on its chain (one primary per chain, atomic swap) |
| GET  | `net.openfederation.identity.getDidAugmentation` | No | W3C DID-Core verificationMethod + assertionMethod entries derived from the DID's linked wallets (CAIP-10 blockchainAccountId) |
| POST | `net.openfederation.wallet.retrieveForUpgrade` | Yes | One-shot plaintext export of a Tier 1 wallet's private key; password re-auth required |
| POST | `net.openfederation.wallet.finalizeTierChange` | Yes | Atomic tier swap: drops old custody, optionally stores new encrypted blob, revokes consents, updates `custody_tier`. Supports 1→2, 1→3, 2→3 |

## OpenFederation Progressive-Custody Wallets

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.wallet.provision` | Yes | Tier 1 only: PDS generates a wallet, encrypts the key at rest, links the address to the caller's DID |
| POST | `net.openfederation.wallet.sign` | Yes | Tier 1 only: sign a message with a custodial wallet; requires `X-dApp-Origin` header or body `dappOrigin` and an active consent grant |
| POST | `net.openfederation.wallet.signTransaction` | Yes | Tier 1 only: sign an EVM transaction (returns signed RLP) or Solana message bytes (returns base58 signature); same consent + tier gate as `wallet.sign` |
| POST | `net.openfederation.wallet.grantConsent` | Yes | Removed: returns 403 `UserApprovalRequired`; use `requestConsent` |
| POST | `net.openfederation.wallet.requestConsent` | Yes | Ask the user for signing consent (wallet, `allowedContracts`, value limits, TTL default 1h, max `WALLET_CONSENT_MAX_HOURS`); returns `approveUrl` on the PDS |
| GET | `net.openfederation.wallet.getConsentRequest` | Yes | Status of a consent request: pending / approved / denied / expired |
| POST | `net.openfederation.wallet.approveConsentRequest` | No (password) | Used by the PDS approval page only; Origin must be the PDS; password checked with login lockout |
| POST | `net.openfederation.wallet.revokeConsent` | Yes | Revoke consent by id or by (dappOrigin, chain?, walletAddress?) scope |
| GET  | `net.openfederation.wallet.listConsents` | Yes | List the caller's active (unrevoked, unexpired) Tier 1 signing consents |

## OpenFederation Partner API

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.partner.register` | X-Partner-Key | Register a user without an invite. With a `ticket` signed by the partner's backend (required when the key has a ticket key): `approved` and returns tokens. Without one: `pending`, a verification email is sent, no tokens; verifying the email approves the account |
| POST | `net.openfederation.partner.createKey` | Admin | Generate a new partner API key (shown once) |
| GET  | `net.openfederation.partner.listKeys` | Admin | List all partner keys with stats |
| POST | `net.openfederation.partner.revokeKey` | Admin | Revoke a partner key |
| POST | `net.openfederation.partner.verifyKey` | Admin/Partner manager | Mark a key verified by fetching `/.well-known/openfederation-partner.json` from each of its allowed origins (https, public hosts only in production). `VerificationFailed` with the reasons otherwise |

## OpenFederation Admin

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| GET  | `net.openfederation.audit.list` | Admin | List audit log entries with filters |
| GET  | `net.openfederation.server.getConfig` | Admin | Get server config and stats |
| POST | `net.openfederation.admin.createVerificationChallenge` | Admin | Send identity verification nonce to user |
| POST | `net.openfederation.admin.verifyChallenge` | Admin | Verify nonce response from user |
| POST | `net.openfederation.admin.createExportSchedule` | Admin | Scheduled exports of a community: `{ communityDid, interval: daily \| weekly \| monthly, retentionCount? }` |
| GET  | `net.openfederation.admin.listExportSchedules` | Admin | Export schedules with their last run |
| POST | `net.openfederation.admin.deleteExportSchedule` | Admin | Remove a community's export schedule |
| GET  | `net.openfederation.admin.listExportSnapshots` | Admin | Snapshots taken for `communityDid` |
| POST | `net.openfederation.admin.importRepo` | Admin | Restore a repository from a CAR backup (`?did=`, body `application/vnd.ipld.car`, at most 100 MB) for a DID with no repo here. Verified like `com.atproto.repo.importRepo` (DID, signature against the DID's current atproto key, complete record tree) and stored in one transaction. Output `{ did, rootCid, blockCount, recordCount }`. Errors: `InvalidRequest`, `RepoAlreadyExists` (409), `InvalidCar`, `DidMismatch`, `UnresolvableDid`, `InvalidSignature`, `InvalidRepo`, `PayloadTooLarge` (413) |
| GET  | `net.openfederation.admin.getServerSettings` | Admin | The settings an admin can change at runtime (#410): `settings[]` of `{ id, envVar, value, source, fixed, fallback, fallbackSource, changedAt? }`, plus `profile?`, `problem?` (saved changes ignored because they conflict with the environment), `refreshSeconds` and `identityDirectory` (`{ registersIn, readsFrom[] }`: the PLC directory new identities are registered in and the directories they are looked up in, in order; `PLC_DIRECTORY_URL` / `PLC_RESOLVER_URLS`, shown only, not changeable here). `source` is `environment` (fixed: shown, never changeable here), `admin`, `setup` (the setup wizard's choice) or `default` |
| POST | `net.openfederation.admin.updateServerSettings` | Admin | `{ changes: { <id>: value \| null } }`; null drops the admin's change. All or nothing, applied without a restart (other instances within `refreshSeconds`), each change audited as `server.settings.update` with `before` and `after`. Errors: `InvalidRequest`, `InvalidSetting` (with `setting`), `InvalidCombination` (offered first not offered; device signing without Self or Assisted), `SettingFixedByEnvironment` |

### Server settings (#410)

Settings ids and the environment variable each is otherwise read from: `pseudonymsEnabled` (`PSEUDONYMS_ENABLED`), `pseudonymTokensPerEpoch` (1–1000), `pseudonymProbationDays` (0–365), `pseudonymProbationDailyWrites` (1–100000), `custodyAllowed` (list of `custodial`/`assisted`/`self`), `custodyDefault`, `deviceSigningAllowed`, `inviteRequired`, `emailVerificationPolicy`, `migrationAccounts` / `migrationCommunities` (`open`/`invite`/`closed`), `migrationPseudonyms` (`open`/`token`/`closed`), `federationPeers` (up to 50 https addresses; `PEER_PDS_URLS` still adds to it from the environment), `accountApproval` (`ACCOUNT_APPROVAL`: `manual`/`automatic`), `communityOwnerInvites` (`COMMUNITY_OWNER_INVITES`: `true`/`false`), `defaultAppearance` (`DEFAULT_APPEARANCE`: `pds-basic`/`openfederation`/`opennewsrooms`).

**Community owners may create invite codes (`communityOwnerInvites`, #403).** Whether the owner of a community who is not a PDS admin may make community invite codes with `invite.create` (`community`); admins always may. Each code is also a sign-up code for this server, so the default follows invite-only sign-up: **off** while `inviteRequired` is on, **on** when sign-up is open (from wherever `inviteRequired` comes: environment, admin, setup wizard). An explicit value, from the environment, an admin or the wizard, wins over that; neither profile changes it; a demo server defaults it on. The setup wizard writes it only when the choice differs from that default. Turning it off refuses new owner-made codes (`CommunityOwnerInvitesOff`) and leaves existing codes working. An unknown value in the environment stops the server.

**Approving new accounts (`accountApproval`).** `manual` (the default, under both profiles): a new account from `account.register`, `account.registerSelfCustody` or OAuth sign-up starts `pending` and cannot sign in until an admin or moderator calls `account.approve`. `automatic`: it starts `approved` (with `approved_at`, `approved_by` NULL) and is audited as `account.approve` with no actor and `meta: { via: 'automatic', setting: 'ACCOUNT_APPROVAL', handle }`, like the approval email verification gives a partner sign-up. Invite-only sign-up still applies. Turning it on approves nobody already waiting. Unaffected: pen names (their own path, never audited), accounts moving in (`com.atproto.server.createAccount` opens them deactivated; `activateAccount` approves them, gated by `MIGRATION_ACCOUNTS`), and `partner.register` (a signed ticket approves; without one, verifying the email does).

**Demo servers.** `getPublicConfig.demo` is `{ enabled: false }`, or on a demo server (`DEMO_MODE=true`, environment only) `{ enabled: true, resetSchedule, nextResetAt }`: the cron schedule (UTC) and the ISO time when everything on it is next deleted. While the reset runs every request but `/health` answers `503 DemoResetting`. See [DEMO-SERVERS.md](DEMO-SERVERS.md).

**Default appearance (`defaultAppearance`).** Published as `getPublicConfig.appearance.defaultPreset`. The dashboard uses it for anyone who has not chosen a look; a person's own choice always wins. An unknown value in the environment warns and falls back to `openfederation`; a dashboard that lacks a preset ignores it.

**Precedence:** environment variable > an admin's change (table `server_settings`) > the setup wizard's choice (its settings file) > on a demo server (`DEMO_MODE=true`) the demo defaults ([DEMO-SERVERS.md](DEMO-SERVERS.md)) > the `OPENFEDERATION_PROFILE` default > the built-in default. The wizard's choices for these settings are not loaded into the environment, so they stay changeable here. Turning something off only stops new things: existing pen names, accounts in a mode no longer offered, devices already signing and finished moves keep working. `getPublicConfig`, `describeServer` and `server.getConfig` show the values in effect.

## OpenFederation Contact Graph

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.contact.sendRequest` | Yes | Send a contact request; 409 if pending or already contacts |
| POST | `net.openfederation.contact.respondToRequest` | Yes | Accept or reject an incoming request (accept creates contact records on both repos) |
| POST | `net.openfederation.contact.removeContact` | Yes | Remove an accepted contact (cooperatively removes from counterpart's repo) |
| GET  | `net.openfederation.contact.list` | Yes | List the caller's accepted contacts, paginated |
| GET  | `net.openfederation.contact.listIncomingRequests` | Yes | List pending requests addressed to the caller |
| GET  | `net.openfederation.contact.listOutgoingRequests` | Yes | List pending requests sent by the caller |
| POST | `net.openfederation.contact.withdrawRequest` | Yes | Cancel a pending outgoing request by `rkey` |
| POST | `net.openfederation.contact.block` | Yes | Block `subject` (a DID) |
| POST | `net.openfederation.contact.unblock` | Yes | Lift a block |
| GET  | `net.openfederation.contact.listBlocks` | Yes | The caller's blocks, paginated |
| GET  | `net.openfederation.contact.listMutualContacts` | Yes | Contacts the caller shares with `subject`, paginated |
| GET  | `net.openfederation.contact.listFriendOfFriends` | Yes | Second-degree contacts, most mutual contacts first, paginated |

## OpenFederation Notifications

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| GET  | `net.openfederation.notification.list` | Yes | The caller's notifications: `category?`, `unreadOnly?`, `limit`, `cursor` |
| GET  | `net.openfederation.notification.unreadCount` | Yes | Unread count |
| POST | `net.openfederation.notification.markRead` | Yes | `{ ids: [uuid] \| "all" }` → `{ marked }` |

## OpenFederation Forum & Events

Forum threads and posts are stored as ATProto records in the **author's** user repo (`net.openfederation.forum.thread` / `net.openfederation.forum.post`). Calendar events are stored in the **community's** repo (`community.lexicon.calendar.event`); RSVPs are stored in the **attendee's** user repo. All four collections are aggregated into index tables (`forum_threads`, `forum_posts`, `event_rsvps`) for efficient reads. Use `scripts/backfill-forum-index.ts` to rebuild the index from `records_index`.

Reads are visibility-gated for private communities: `getThread`, `listThreads`, `calendar.listEvents`, and `calendar.listRsvps` all 404 for outside callers — those who are neither the owner, a PDS admin, nor a member (`requireCommunityReadable`, since `831285b`, 2026-07-10). "No" in the Auth column below means no auth is *required*, not that the endpoint is unconditionally public — the community's own visibility still applies.

Moderation (`hidePost`/`hideThread`) requires the dedicated `community.forum.moderate` permission, distinct from `community.forum.write` since 2026-07-03 — a member who can post is not automatically able to hide content.

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| POST | `net.openfederation.forum.createThread` | Member | Create a new forum thread in a community; stores record in author's repo |
| POST | `net.openfederation.forum.createPost` | Member | Reply to a thread (or a specific post); stores record in author's repo |
| GET  | `net.openfederation.forum.getThread` | No* | Get thread metadata plus replies (moderators also see hidden ones), paginated |
| GET  | `net.openfederation.forum.listThreads` | No* | List threads for a community (moderators also see hidden ones), ordered by recent activity |
| POST | `net.openfederation.forum.deletePost` | Author; with `community`, its owner or a PDS admin | Delete the caller's own post record and decrement thread post count. With `community`: delete a post imported into it (`forum.importBatch`); its key is remembered so a re-import leaves it out |
| POST | `net.openfederation.forum.hidePost` | Mod (`community.forum.moderate`) | Soft-hide an individual post via index flag; underlying record is preserved |
| POST | `net.openfederation.forum.hideThread` | Mod (`community.forum.moderate`) | Soft-hide a thread via index flag; underlying record is preserved |
| POST | `net.openfederation.forum.importBatch` | Owner or PDS admin | Import up to 100 threads and 100 posts from another platform (`platform: "discord"` or `"slack"`) into the community's own repo, signed by the community; see below |
| POST | `net.openfederation.forum.importBlob` | Owner or PDS admin | `?community=<did>`, body the file: one attachment of an imported message, stored as a blob of the community's repo for `importBatch` to link; see below |
| POST | `net.openfederation.calendar.createEvent` | Member | Create a calendar event; stores record in the community's repo |
| GET  | `net.openfederation.calendar.listEvents` | No* | List calendar events for a community |
| POST | `net.openfederation.calendar.rsvp` | Member | Submit or update an RSVP for a calendar event |
| GET  | `net.openfederation.calendar.listRsvps` | No* | List RSVPs for an event with per-status counts |

\* Gated by community visibility — see note above.

### Importing history from another platform (`forum.importBatch`, #86, #403)

Written for `ofc community import discord|slack` (see `cli/README.md`), which reads the export and sends batches; any client may call it.

- **Input:** `{ community, platform: "discord" | "slack", threads?: [{ channelId, title, tags?, createdAt }], posts?: [{ channelId, messageId, replyToMessageId?, text, createdAt, editedAt?, author?, attachmentCount?, embeds? }] }`. Discord ids are snowflakes (decimal strings, < 2^63). Slack channel ids are `C…` or `G…` (never `D…`, direct messages), message ids are the message's `ts` (`1700000000.123456`, unique within its channel; from 2013 on). At most 100 threads and 100 posts; posts oldest first. A post's thread (`channelId`) must be in the batch or already imported; `replyToMessageId` must be a post earlier in the batch or already imported in the same channel (a Slack thread reply names its thread's first message). `embeds`: at most 4 blob refs that `forum.importBlob` returned for this community, no more than `attachmentCount`. Unknown fields, bad ids or times, over-long strings (title 300, text 10 000, tag 64, author 100 UTF-8 bytes), a blob not uploaded for the community, and a post with neither text nor attachments are refused (`InvalidRequest`, `ThreadNotFound`, `ParentNotFound`); a refused batch writes nothing.
- **Output:** `{ threads: { created, existing, deleted }, posts: { created, existing, deleted } }`.
- **What is written:** `net.openfederation.forum.thread` / `.post` records in the **community's** repository, in one signed commit per batch. They carry no `author` (nothing is written in a source user's name) and an `importedFrom` object: `{ platform, channelId }` on a thread; `{ platform, channelId, messageId, author?, editedAt?, attachmentCount? }` on a post; linked images are the post's `embeds`. `createdAt` is the original time; the commit carries the import time. Visibility follows the community: a private community's imported history, attachments included, is readable by its members only.
- **Record keys** are derived from the source ids (the lexicons declare `key: tid`), so the same message always lands at the same address. Discord: the snowflake's 63 bits written as a TID. Slack: the same shape, milliseconds since 2013-01-01, then the microseconds, then 12 bits of a hash of the channel id; a channel's key is 40 bits of a hash of its id. A record already there is left alone and counted as `existing` (and re-indexed), which makes a re-run or a resumed run safe; one at that key that is not an import of the same source message is refused.
- **Deleted stays deleted:** an imported post deleted with `forum.deletePost` (`{ rkey, community }`, owner or PDS admin) leaves a tombstone, its key in `forum_import_tombstones`, nothing of its content. A later batch skips it and counts it as `deleted`, with or without the importer's checkpoint; a post replying to it is imported without the `parent` link.
- **Attachments (`forum.importBlob`):** POST `?community=<did>` with the file as the body. Owner or PDS admin; the community must be active. `Content-Type` must be one of the server's blob types (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) **and** match the file's first bytes (a renamed executable, an SVG, a PDF are refused: `InvalidMimeType`); at most the server's blob limit, capped at 1,000,000 bytes (`BlobTooLarge`, 413). Stored for the community's DID (served by `com.atproto.sync.getBlob` with the community's DID) and returned as `{ blob }`. The importer only ever sends local files; it never fetches Discord or Slack links.
- **Rate limit:** `IMPORT_RATE_LIMIT` per IP per minute (default 30), counted separately for batches and for attachment uploads. Audited as `forum.import` with counts only (no titles, text or names); uploads are not audited one by one.

## OpenFederation Activity Timelines

| Method | NSID | Auth | Description |
|:---|:---|:---|:---|
| GET | `net.openfederation.activity.getUserTimeline` | Yes (local account; not service-auth) | Activity across every community the caller belongs to (hosted here, named by the caller's membership records, or found on configured peers), newest first. `limit` (1–100, default 30), `cursor`. Returns `entries`, `cursor?`, `unreachable` (community DIDs whose PDS did not answer in time) and `unreachablePeers` (peer URLs that could not be asked; a server reached only through membership records names its claimed communities in `unreachable` instead) |
| GET | `net.openfederation.activity.listCommunityActivity` | Yes (session, OAuth or service-auth) | Merged activity of up to 25 communities hosted here (`community`, repeated), `limit`, `cursor`. Returns `entries`, `cursor?` and `unavailable`: requested communities not listed, whether missing, not active, or private and the caller is not a member, all answered alike |

An entry is `{ id, kind, community, actor?, uri?, cid?, createdAt, summary? }`. `kind` is one of `member.joined`, `joinRequest.created`, `proposal.created`, `event.created`, `forum.thread.created`; `summary` carries a few display fields (`handle`, `role`, `title`, `name`, `startsAt`, `action`, `targetCollection`, `status`). The cursor is opaque and the same for both methods.

**Design (#42).** Home-PDS fan-out, no push index and no AppView. The caller's own PDS reads the communities it hosts straight from the database, in one query: the member rows (`members_unique`), pending join requests, proposal and calendar-event records (`records_index`) and forum threads (`forum_threads`). Nothing new is written to produce activity. Since #385 it also reads the caller's own membership records (below): for each community they name that is not hosted here, it resolves the community's PDS from its DID document and asks that server the same way as a peer. For each peer in `FEDERATION_PEERS` (the same list `community.discover` uses), the fallback for memberships with no home record, it asks, in parallel and with a service-auth token signed by the caller's key (`aud` = the peer's service DID from `describeServer`, `lxm` = the method), `community.listMine` for the caller's memberships there (kept only when the community's DID document names that peer as its PDS) and then `activity.listCommunityActivity` for their activity. Entries are merged newest first by the time the community's PDS recorded them (UTC, microseconds), ties broken by `id` in byte order, so a cursor (`createdAt|id`) is stable.

- **Privacy** is decided by the PDS that hosts the community, per request: a public community for any authenticated caller, a private one for its members, owner and PDS admins (the rules of `requireCommunityReadable`); join requests for the owner and PDS admins only (as `listJoinRequests`); hidden forum threads never. Taken-down, importing and moved copies are not served. Entries from a peer are kept only for communities that peer was asked about, and their fields are bounded.
- **Caching:** each community's feed for 10 s (after the access check, so it is only handed to viewers who may read it); a peer's answer for 10 s and the caller's memberships on a peer for `FEDERATION_CACHE_TTL_MS` (default 5 min), per caller.
- **Limits:** up to 100 communities hosted here (most recently joined) and 100 per peer (calls of 25). A peer gets 450 ms; one that does not answer is left out of that page and named in the response, and its call finishes in the background (up to 5 s) to fill the cache. Paging past a page that missed a peer does not bring that peer's skipped entries back.
- **Membership is confirmed by the community:** a server is asked `listMine`, which reads the community's own member records; a membership record at home that the community's PDS does not confirm is a bookmark and its activity is not shown. A server named both by a home record and the peer list is asked once. Up to 100 membership records (most recent first) and 20 servers besides the configured peers per timeline; a community DID is resolved within the same deadline (cached for `FEDERATION_CACHE_TTL_MS`).
- **Not covered:** private-community memberships on PDSes that are not configured peers (they have no home record, by design); forum posts, RSVPs and votes as activity; push notifications. Measured with 20 memberships hosted here: p95 about 12 ms uncached (`tests/api/net.openfederation.activity.timeline.test.ts`).

### Membership records in the member's repo

`net.openfederation.community.membership` (#385) is the member's side of a membership, kept in the member's own repo as a follow is in AT Protocol: `{ $type, community, createdAt }` at rkey = the community's DID (one per community). The community's `net.openfederation.community.member` record stays the authority: a home record the community does not confirm is a bookmark, not a membership.

- **Written** in the same request as the community-side record, as a signed commit in the member's repo, by `community.join` (open policy), `community.resolveJoinRequest` (approve) and `community.create` (the owner); **deleted** by `community.leave` and `community.removeMember`. Never fails the join or leave: the community-side record is what counts.
- **Public communities only.** A member's repo is public, so a record for a private community would say who belongs to it ([ADR-001](adr/ADR-001-federation-privacy.md)); private memberships are found through peers. When a community turns private (`community.update`, a settings record write or an approved proposal), the records naming it are removed from the repos this PDS holds; records on other PDSes cannot be, and `community.update` counts them as `membershipRecords.elsewhere` so the dashboard can warn the owner.
- **Pseudonyms:** the record goes in the repo of the DID that joined, so a pseudonym's membership is in the pseudonym's repo, never in the person's main account.
- **Only when this PDS may sign the member's repo:** a member from another PDS, or an account using device signing (#240), gets `homeRecord.written: false` and writes it from their home or device. The SDK's `joinCommunity` / `leaveCommunity` do this for communities on other PDSes (join there with a service-auth token, then write or delete the record at home).
- **Backfill** for memberships from before #385: `node --import ./scripts/register-ts-node.mjs scripts/backfill-membership-records.ts` reports; `--apply` writes (public communities, members whose repo is here; idempotent; `--community <did>` limits the run).

## OpenFederation Pseudonyms

Anonymous accounts that the owner can later reveal. The PDS never stores or logs which account owns a pseudonym. Client library: `packages/openfederation-pseudonym`. Pseudonym endpoints write no `audit_log` entries, and pseudonym accounts are refused (indistinguishably) by email, password and recovery flows. Pseudonyms are ordinary `did:plc` accounts with `auth_type='pseudonym'`.

| Method | NSID | Auth | Rate limit | Description |
|:---|:---|:---|:---|:---|
| GET  | `net.openfederation.pseudonym.getTokenKeys` | No | discovery | Public blind-signature keys: `{ keys: [{ epoch, publicKey }] }` for the current and previous epoch (`YYYY-MM`, UTC). Fetch without credentials. |
| POST | `net.openfederation.pseudonym.collectTokens` | Approved local account | create | Input `{ epoch, blindedMessages[] }` (epoch = current UTC month; exactly `PSEUDONYM_TOKENS_PER_EPOCH` base64url strings). Output `{ epoch, blindSignatures[] }`. Errors: `WrongEpoch`, `AlreadyCollected` (409, one batch per epoch), `Forbidden` (pseudonym, external or service-auth callers), `InvalidRequest`. |
| POST | `com.atproto.server.reserveSigningKey` | No | create | Input `{ did? }`. Output `{ signingKey }` (a secp256k1 `did:key`). The caller names it as `verificationMethods.atproto` in its own genesis op; the key is consumed by `createAccount`. With `did` (account migration) the reservation is bound to that DID, replaces any earlier one for it, and is consumed by `com.atproto.server.createAccount`; without it the reservation stays anonymous. |
| POST | `net.openfederation.pseudonym.createAccount` | Anonymous (creation token) | create | Input `{ did, token }`. The PDS reads the DID's PLC log, checks the genesis op (exactly one op, this PDS as endpoint, handle under the handle suffix, reserved signing key, pseudonym commitment) and spends the token. Output (201) `{ did, handle, status: 'approved' }`. Errors: `InvalidRequest`, `InvalidToken`, `TokenSpent`, `InvalidGenesis`, `SigningKeyNotReserved`, `AlreadyExists` (409). |
| POST | `net.openfederation.pseudonym.getLoginChallenge` | No | auth | Input `{ ownerKey }` (secp256k1 `did:key`). Output `{ challengeId, challenge, serviceDid }`. Always issues a challenge, so it does not reveal which keys have accounts. Challenges expire after 5 minutes and are deleted when used. |
| POST | `net.openfederation.pseudonym.createSession` | No | auth | Input `{ challengeId, signature }` (owner-key signature over the login message). Output `{ did, handle, accessJwt, refreshJwt, active }`. Errors: `Unauthorized` (every bad credential, indistinguishably), `AccountNotActive` (403). |
| POST | `net.openfederation.pseudonym.signLink` | Yes (local account) | create | Input `{ statement }` (canonical link statement). Output `{ ownerDid, sig, signingKey }`: the owner's signature made with the caller's repo key. Errors: `InvalidStatement`, `Forbidden` (statement names another owner; pseudonym, external or service-auth callers). The PDS sees the link while signing and keeps nothing. **Custodial key:** the PDS holds the owner's signing key, so a link signed here proves the PDS signed it, not that the person consented; the operator (or anyone with the database and `KEY_ENCRYPTION_SECRET`) could create a pseudonym committing to any local account and sign a link for it. |

Record types (stored in repos only when the owner chooses to publish):

| Collection | Description |
|:---|:---|
| `net.openfederation.pseudonym.link` | Dual-signed link between a pseudonym and its owner: `statement`, `pseudonymSig`, `ownerSig`, `ownerSigningKey`, `commitmentSalt`, `genesisOp`, `createdAt`. Published to both repos on a public reveal. |
| `net.openfederation.authorship.claim` | Claim of authorship over content: `contentHash` (SHA-256, 64 lowercase hex), optional `url`, `title`, `publishedAt`, `createdAt`. |

Changed behavior on existing endpoints:

- `NoEmail` (400): `com.atproto.server.confirmEmail`, `com.atproto.server.requestEmailConfirmation` and `net.openfederation.admin.createVerificationChallenge` return it for accounts without an email address (pseudonyms).
- `ProbationLimit` (429): `com.atproto.repo.createRecord`, `putRecord`, `uploadBlob`, `net.openfederation.forum.createThread`, `forum.createPost` and `calendar.createEvent` return it when a pseudonym still in probation exceeds its daily write cap.

Environment variables:

| Variable | Default | Notes |
|:---|:---|:---|
| `PSEUDONYM_TOKENS_PER_EPOCH` | 20 | Creation tokens each approved account can collect per month; also the exact batch size `collectTokens` accepts |
| `PSEUDONYM_PROBATION_DAYS` | 7 | Days a new pseudonym is write-limited; `0` disables probation |
| `PSEUDONYM_PROBATION_DAILY_WRITES` | 20 | Writes per day while on probation. Counters live in memory only and reset on restart |

## Account migration

Moving an account to this PDS from another one, following AT Protocol account migration: open the account here (deactivated), import the repository, copy blobs, point the DID at this PDS, then activate. Built in slices (#250). Pseudonyms move with their own key; user accounts move with the old PDS's help (#266), or, for `assisted` and `self` accounts, with the recovery phrase alone ([ADR-004](adr/ADR-004-self-custody-move-in.md), #382); communities move with the owner's rotation key (#267, [ADR-002](adr/ADR-002-community-migration.md)).

**Nobody is locked out, nothing is lost (#265).** A deactivated account keeps a session: `createSession`, `net.openfederation.pseudonym.createSession` and `refreshSession` all work and return `active: false, status: 'deactivated'`. That session reaches only the endpoints marked *while deactivated* (status, import, blobs, credentials, activate, deactivate, session and read endpoints, `account.export`); everything else answers `AccountDeactivated` (403). An account is switched on only where its DID points, so one DID never has two live homes, and a copy left behind by a move is switched on again simply by pointing the DID back: `moveAccount` to a PDS that still holds the old copy signs in to it, refills it from the current home and activates it. Nothing is deleted while a DID points at this PDS. The only automatic clean-up removes copies that never activated here and whose DID named another PDS on two sweeps in a row, `MIGRATION_CLEANUP_DAYS` apart (sweeps never run at start-up; `0` disables). It keeps a flag, not a timestamp, and does nothing when the PLC directory is unreachable. The copy left behind by a move away is never swept.

**Communities.** Ownership is by DID (`communities.owner_did`), so an owner whose account lives on another PDS administers the community through cross-PDS service auth. A community that moved away has `status = 'moved'`: reads keep working, every write answers `CommunityMoved` (403), `listAll` hides it, and it is never deleted automatically; one still arriving answers `CommunityImporting`. The weekly sweep also marks communities whose DID now names another PDS. `net.openfederation.community.transfer` is gone; the dashboard's community page has a Move card instead (owner's rotation key, `migrateIn` on the new PDS, then `activate`), and `/account/move` moves a user account.

**The gate.** `MIGRATION_ACCOUNTS` (`open` / `invite` / `closed`, default `invite`) applies to user accounts, `MIGRATION_PSEUDONYMS` (`open` / `token` / `closed`, default `open`) to pseudonyms; both appear in `net.openfederation.server.getPublicConfig` as `migration`. A refusal happens at `createAccount`, before anything has changed anywhere. Pseudonyms are never asked for an invite code, because a code can say who handed it out; `token` spends a blind creation token in the same transaction, so this PDS learns only that a pass was used, not whose. `moveAccount` in `@open-federation/pseudonym` runs the whole move for a pseudonym.

| Method | NSID | Auth | Rate limit | Description |
|:---|:---|:---|:---|:---|
| POST | `com.atproto.server.createAccount` | Proof JWT or service auth (see description) | create | Imports an existing DID; new accounts use `net.openfederation.account.register`. Input `{ did, handle }`: `handle` must end with this PDS's handle suffix. **User accounts** (revision 3): the Bearer token is service auth minted by the old PDS (`com.atproto.server.getServiceAuth` with `aud` = this PDS's service DID and `lxm = com.atproto.server.createAccount`), the body also carries `email`, `password` and, under `MIGRATION_ACCOUNTS=invite`, `inviteCode`. This PDS makes a rotation key for the account, splits it 2-of-3 like at sign-up, keeps shares 2 and 3 in the vault and returns share 1 as `rotationDeviceShare`; the public key is what `getRecommendedDidCredentials` recommends. The password works at once for the limited session. Audited as `account.migrateIn`. **`assisted` / `self` accounts without the old PDS** (revision 5, [ADR-004](adr/ADR-004-self-custody-move-in.md)): when the DID's current PLC state publishes `openfederation_owner` and no service auth is sent, the proof JWT described for pseudonyms below is accepted, signed by the DID's **first** rotation key only (not a lower one: in `assisted` the old PDS holds the second). Same body as a user account (`email`, `password`, `inviteCode` under `invite`); allowed under `MIGRATION_ACCOUNTS=open` and `invite`, refused under `closed`. The account arrives as **`self`**: no rotation key is made here, no vault shares, no `rotationDeviceShare`; refused with `CustodyModeNotAllowed` when `self` is not in `IDENTITY_CUSTODY_ALLOWED`. If the DID already points here (`leavePds` first), it must name the key reserved for it (`reserveSigningKey` with `did`), else `SigningKeyNotReserved`. Audited as `account.moveIn` with `meta: { did, handle, method: 'rotation-key' }`. **Pseudonyms**: Optional `token` (revision 2): a blind creation token, required for a pseudonym when `MIGRATION_PSEUDONYMS=token`, ignored otherwise. Proof of control: a Bearer JWT shaped like service auth (`iss` = `did`, `aud` = this PDS's service DID, `lxm` = `com.atproto.server.createAccount`, short `exp`, single use) signed by one of the DID's current PLC rotation keys; for a pseudonym that is the owner key, so the old PDS does not have to help. Opens the account **deactivated** with an empty repo signed by the key reserved for the DID (or a fresh one) and returns `{ did, handle, accessJwt, refreshJwt }`. No audit for pseudonyms. Errors: `InvalidRequest` (no `did`), `UnresolvableDid`, `UnsupportedDomain`, `InvalidHandle`, `HandleNotAvailable`, `IncompatibleDidDoc` (a pseudonym with service auth, or a user DID without `openfederation_owner` and without service auth), `SigningKeyNotReserved`, `CustodyModeNotAllowed` (403), `AuthRequired`/`InvalidToken` (401), `AlreadyExists` (409), `MigrationNotAllowed` (403, policy `closed`), `InvalidToken`/`TokenSpent` (400, policy `token`), `InvalidPassword`, `InvalidInviteCode`, `InviteInvalid`/`InviteExpired`/`InviteUsed`/`InviteBound` (403). |
| GET | `com.atproto.server.checkAccountStatus` | Yes (own account, also while deactivated) | — | Output `{ activated, validDid, repoCommit, repoRev, repoBlocks, indexedRecords, privateStateValues, expectedBlobs, importedBlobs }`. `validDid` is true once the DID's PLC state names this PDS as `atproto_pds` and this PDS's key as `atproto`. `expectedBlobs` counts the distinct blobs the account's records reference; `importedBlobs` how many of them this PDS holds for it. |
| POST | `com.atproto.repo.importRepo` | Yes (the account itself, deactivated) | create | Body: the CAR exported by the old PDS (`application/vnd.ipld.car`, at most 100 MB). Fully verified before anything is stored: the commit names this account's DID, is signed by the DID's **current** atproto key (the old PDS's key until the DID is pointed here, which is why import comes before the PLC update), and the record tree is complete. Replaces the account's repository in one transaction, so it can be repeated. **Exception** (revision 3, [ADR-004](adr/ADR-004-self-custody-move-in.md), decision 2): a `self` account that opened with its rotation key and has never been activated may also import a CAR signed by the `atproto` key of the PLC operation immediately before the one that points the DID here, when that pointing operation is the latest, its `prev` is the one before, the one before publishes `openfederation_owner`, and it is signed by that state's first rotation key (checked here) which it keeps first. Nothing older, no other signer, no other account. Errors: `InvalidCar`, `DidMismatch`, `UnresolvableDid`, `InvalidSignature`, `InvalidRepo`, `PayloadTooLarge` (413), `Forbidden` (not deactivated, or service auth). A copy left behind by a move uses it to catch up before moving back. |
| GET | `com.atproto.repo.listMissingBlobs` | Yes (own account, also while deactivated) | — | Params `limit` (1–1000, default 500), `cursor`. Output `{ blobs: [{ cid, recordUri }], cursor? }`: blobs the account's records reference that this PDS holds no copy of, in CID order, each with one record that references it. |
| POST | `com.atproto.repo.uploadBlob` | Yes | — | Also allowed for an account that is moving here and not yet activated, to copy its blobs; those uploads skip pseudonym probation. |
| GET | `com.atproto.sync.listBlobs` | No (private community repos gated like `getRepo`) | — | Params `did`, `since` (accepted and ignored: the full list is returned), `limit` (1–1000, default 500), `cursor`. Output `{ cids, cursor? }`: the blob CIDs the repo's records reference, in CID order. Unreferenced uploads are not listed. Error `RepoNotFound`. The old PDS side of a move. |
| GET | `com.atproto.identity.getRecommendedDidCredentials` | Yes (the account itself, also while deactivated) | — | What the account should put in its DID to live here: `{ alsoKnownAs: ['at://<handle here>'], verificationMethods: { atproto: <this PDS's key for it> }, services: { atproto_pds: { type: 'AtprotoPersonalDataServer', endpoint } } }`. `rotationKeys: [<this PDS's custodial key>]` for a user account (revision 2); none for a pseudonym, which keeps its own. |
| POST | `com.atproto.identity.requestPlcOperationSignature` | Yes (user account whose rotation key this PDS holds) | create | The old PDS's side of a user move (#266): emails a one-time code (15 minutes). Errors `NotCustodial` (pseudonym, external, or no vault shares), `NoEmail`, `EmailDeliveryFailed` (502). Audited. |
| POST | `com.atproto.identity.signPlcOperation` | Yes (same) | create | Input `{ token, password, rotationKeys?, alsoKnownAs?, verificationMethods?, services? }`: the DID's current PLC state with the given fields replaced, signed with the rotation key this PDS holds. Two checks before signing, the emailed code and the password (the password is this PDS's addition to the standard shape). The key is rebuilt from its Shamir shares for the call and wiped. Output `{ operation }`. The client checks the new PDS holds everything (`checkAccountStatus`) before asking; this PDS checks the operation keeps at least one rotation key and a PDS endpoint. Errors `NotCustodial`, `InvalidToken` (missing, wrong, used or expired code), `AuthenticationRequired` (401, wrong password), `InvalidRequest`. Audited, including refusals. |
| POST | `com.atproto.identity.submitPlcOperation` | Yes | create | Input `{ operation }`: a signed operation that continues the caller's DID's current chain (`prev` must be the current operation's CID); posted to the PLC directory. Errors `InvalidRequest`, `PlcRejected`. |
| POST | `net.openfederation.community.migrateIn` | Proof JWT (see description) | create | A community arrives here. Input `{ did, handle, inviteCode? }`; proof: a Bearer JWT signed by one of the community's PLC rotation keys (`iss` = the community DID, `sub` = the owner's DID, `aud` = this PDS's service DID, `lxm` = this method, short-lived). Gate `MIGRATION_COMMUNITIES` (`open` / `invite` / `closed`, default `invite`). This PDS makes fresh signing and recovery keys, **pulls** the repository from wherever the DID currently points (verified against the DID's current signing key, stored in one transaction), rebuilds `members_unique` and the attestation index from the records, and pulls every referenced blob. The community sits in `importing` until activated; a second call refreshes the copy. Output: counts, `progressCode` (private; opens `checkMigration` while importing, new on each call) plus `recommended`, what to put in the DID (`rotationKeys: [the owner's key, this PDS's recovery key]`, signing key, endpoint, handle). Errors: the gate and invite errors, `AuthRequired`/`InvalidToken`, `IncompatibleDidDoc` (the DID already points here), `AlreadyExists`, `Forbidden` (the copy here belongs to another owner), the import errors, `UpstreamFailure`. |
| GET | `com.atproto.server.describeServer` | No | — | AT Protocol standard: `{ did, availableUserDomains, inviteCodeRequired, phoneVerificationRequired, links }`. `did` is the service DID to use as `aud` in service-auth tokens addressed to this PDS. |
| GET | `com.atproto.sync.getLatestCommit` | No | — | AT Protocol standard: `{ cid, rev }` of a repository's current commit; same access rules as `sync.getRepo`. |
| POST | `com.atproto.server.requestAccountDelete` | Yes (also a deactivated account's limited session) | create | Emails the account a deletion code (`XXXXX-XXXXX`, 15 minutes); a new request replaces the old code. Pseudonyms have no email and use their owner key instead. |
| POST | `com.atproto.server.deleteAccount` | Password + code, or owner-key JWT (pseudonyms) | create | The owner deletes their account here (#269). User accounts: `{ did, password, token }`. Pseudonyms: `{ did }` with a Bearer JWT signed by the owner key (`iss` = did, `lxm` = this method, at most 5 minutes). **Allowed** for an active account, or a deactivated copy whose DID now names another server (left behind by a move, or an abandoned move here). **Refused**: deactivated while the DID still names this server (`AccountDeactivated`: reactivate first, it may be the only copy), suspended or taken down (`AccountModerated`), admin accounts. Removes keys, repository, blobs nobody else owns, memberships and sessions; the DID stays in PLC. Audited as `account.delete` (not for pseudonyms). A community's owner removes a copy left behind with `community.delete`, through service auth from their own PDS. |
| GET | `net.openfederation.community.checkMigration` | Code, owner or admin while importing | — | Params `did`, `code?`. While the community is importing, only its owner (signed in here, or by service auth), an admin, or the `progressCode` from `migrateIn` sees progress; anyone else gets `NotFound`. Once live, readable like the community. Output `{ status, validDid, repoCommit, repoRev, indexedRecords, members, attestations, expectedBlobs, importedBlobs, missingAttestationKeys, recommended? }`. |
| POST | `net.openfederation.community.activate` | Owner (local session or cross-PDS service auth) | create | Input `{ did }`. Switches the community on once the DID names this PDS and its signing key (`IncompatibleDidDoc` otherwise). Fetches the attestation keys from the old home (`getMovedKeys`) and re-wraps them under this PDS's secret; if the old home does not answer the community still activates and the call can be repeated while `missingAttestationKeys > 0`. Signs the repo head with this PDS's key when it is still signed by the old home's (#422): an empty commit with a later rev. |
| GET | `net.openfederation.community.getMovedKeys` | No | create | Param `did`. The old home's side: once the PLC directory names another PDS as the community's home, returns the private attestations' data keys and commitment metadata **sealed to the signing key the DID now names** (`sealed`: ECDH secp256k1 with an ephemeral key, HKDF-SHA256, AES-256-GCM), so only the new home can read them, and marks the copy here `moved`. `NotMoved` while the DID still points here. Audited. |
| POST | `net.openfederation.community.markMoved` | Owner | — | Input `{ did }`. Marks the copy left behind by a move as `moved` once the DID points elsewhere (`NotMoved` otherwise). |
| POST | `com.atproto.server.activateAccount` | Yes | — | Activates a deactivated account only when its PLC state names this PDS as `atproto_pds` and this PDS's key as `atproto` (else `IncompatibleDidDoc`); accounts not in the PLC directory are exempt. `UpstreamFailure` (502, revision 3) when the directory cannot be reached. Bumps the token version, so the migration session ends; log in again. Pseudonyms get no status timestamps. Signs the repo head with this PDS's key when it is still signed by another (the old home's, after a move; #422): an empty commit with a later rev, skipped with device signing on. |
