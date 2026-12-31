# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Version numbers.** The PDS is in development and not yet 1.0. Releases up to 12 November 2026 were numbered 1.0.0–1.5.0; they are renumbered here as 0.1.0–0.6.0, in the same order, and their GitHub releases, tags and security advisories were renamed to match. 1.0.0 will mark the first release recommended for production use.

## [Unreleased]

### Security

- **`ws` 8.23.4** (GHSA-25qv-j4h4-x525, GHSA-8862-65x6-997w, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr: denial of service through WebSocket frames). It comes with `ethers`, which pins 8.23.1 even in its latest release (6.18.0), so an override in `package.json` raises it; remove it once `ethers` asks for 8.23.4 or later. The server opens no WebSocket, neither to clients nor to chain RPC endpoints (`JsonRpcProvider` over HTTP).

### Changed

- **The identity directory is explained where it is chosen and where it is in use.** The setup wizard's Addresses step no longer hides the choice behind "most people leave this alone": it says what a directory is, what each choice means (the OpenFederation directory, or your own, such as the directory server shipped in `plc-server/`), that Bluesky and most apps find people here only once their IDs are in `plc.directory`, that entries there are public and permanent, and that you can install and test first and move later. Admin, Server settings has a new read-only **Identity directory** section: which directory new identities are recorded in, which ones are read and in what order, what that means today, and, until the server registers in `plc.directory`, the steps to move there (see what would be copied, copy, then switch), what changes for people already here and that it cannot be undone. `net.openfederation.admin.getServerSettings` and `updateServerSettings` (revision 5) return `identityDirectory: { registersIn, readsFrom[] }`. No behaviour changes: the directory is still `PLC_DIRECTORY_URL` / `PLC_RESOLVER_URLS`, read at start.
- **106 fewer packages in the server** (production dependencies 355 → 249). S3 blob storage (`BLOB_STORAGE=s3`) no longer uses `@aws-sdk/client-s3`, which brought about a hundred packages for four requests: `src/blob/s3-client.ts` signs put, get, delete and head itself (AWS Signature Version 4, `fetch`). Same settings (`BLOB_S3_*`), same object keys, same addressing (bucket in the path with `BLOB_S3_ENDPOINT`, in the host name on AWS); transient failures are still retried (three attempts), and a request now gives up after 60 seconds instead of waiting indefinitely. Not supported, as before: temporary credentials (session tokens). `@atproto/api` and `@atproto/xrpc` were listed but never imported and are removed.

### Fixed

- **Signing out of Mastodon no longer ends on a 404** (ADR-005). With `OMNIAUTH_ONLY=true` Mastodon sends every sign-out to the OpenID Connect provider's sign-out address, which the provider did not have. New `{issuer}/end_session` (RP-initiated logout, in discovery as `end_session_endpoint`): there is no sign-in session to end, so it sends the person back to `post_logout_redirect_uri` when that is on the same origin as one of the app's registered redirect URIs (the app known from `client_id` or a signed `id_token_hint`), and shows a signed-out page otherwise. The Mastodon preset now prints `OIDC_IDP_LOGOUT_REDIRECT_URI`. The Mastodon demo's media volume is mounted at `/opt/mastodon/public/system`, where Mastodon 4.5 keeps uploads (avatars failed with "Permission denied").
- **Lemmy can resolve a community's ActivityPub actor** ([#80](https://github.com/athlon-misa/openfederation-pds/issues/80)). The `Group` actor no longer carries an empty `endpoints: {}`: Lemmy (0.19) requires `sharedInbox` whenever `endpoints` is present and rejected the whole actor, so `!community@pds` and the actor URL failed to resolve. Found with a local Lemmy 0.19.18 against pds.openfederation.net; Mastodon 4.5.8 resolved the community, its linked instances and its key either way. `net.openfederation.community.linkApplication` (revision 5) accepts `appType: "lemmy"`.

### Documentation

- **Pen names are recognisable as pen names, by design** (`docs/IMPLEMENTATION_STATUS.md`, known limits). The "decoy commitment" follow-up is dropped: what is protected is who is behind a pen name, not the fact that it is one.

### Added

- **Following a community from Mastodon works** ([#464](https://github.com/athlon-misa/openfederation-pds/issues/464)). The community's ActivityPub inbox answers a Follow with an Accept signed with the community's key, so the follow no longer stays "requested" forever. The Follow must carry a valid HTTP signature (`rsa-sha256`, covering the request target, host, date and digest) from the actor it names, whose own actor document must list the key; every address the PDS fetches or posts to must be public https in production. The community still never posts and the PDS keeps no list of followers; unfollows and other deliveries are acknowledged and dropped. Checked with Mastodon 4.5.8.
- **Apps get the email of people signing in with an account from another server** ([#461](https://github.com/athlon-misa/openfederation-pds/issues/461)). When an app asks for `email`, the OpenID Connect provider also asks the person's own server for it (`transition:email`; the person sees and approves it there), reads it once and revokes that access. Bluesky users no longer have to type an address into Mastodon or Ghost. Only a server on the new `OIDC_TRUSTED_EMAIL_ISSUERS` (default `https://bsky.social`) is believed when it says the address is confirmed; from any other server the address reaches the app unverified, since anyone can run a server and claim any address. The address is held on the pending sign-in only (migration 066) and gone once the app has its tokens. Plain sign-in to the dashboard and the SDK still asks for the account only.
- **Signing in to the next app takes one click** ([#462](https://github.com/athlon-misa/openfederation-pds/issues/462)). After signing in to one app (Mastodon, Ghost, …) through the OpenID Connect provider, the next app in the same browser offers "Continue as @handle" instead of asking for the account again. It lasts `OIDC_SESSION_DAYS` (default 7, `0` off; migration 067); signing out of any app ends it; an account of this server is checked again every time and loses it with anything that ends all its sessions (password change, sign-out, suspension, …). `prompt=login`, `prompt=none` and `max_age` are honoured. ADR-005 decision 9 is amended.
- **PLC mirror: keep test accounts out of plc.directory** ([docs/ATPROTO-NETWORK.md](docs/ATPROTO-NETWORK.md)). Nothing can be deleted from plc.directory, so the mirror now never publishes a DID that is tombstoned here to a directory that has not seen it (one the target already has gets the tombstone), and takes an allowlist and an exclude list: `PLC_MIRROR_ONLY_DIDS` / `--only-dids-file`, `PLC_MIRROR_EXCLUDE_DIDS` / `--exclude-dids-file` (did:plc only; anything else stops the PLC service).
- **Joining the AT Protocol network: mirror DIDs into plc.directory, check identities** ([docs/ATPROTO-NETWORK.md](docs/ATPROTO-NETWORK.md)). Most AT Protocol apps read DIDs from plc.directory only and resolve handles through DNS or `https://<handle>/.well-known/atproto-did`, so identities registered in this server's own directory, under a handle domain without wildcard DNS, cannot be found by them. `plc-server/mirror.js` copies this directory's operation logs into another directory, one-way and append-only: the operations the target is missing are submitted in order, nothing is re-signed, and a DID whose history differs there is reported and never overwritten. Run once (`node plc-server/mirror.js --source <this directory> [--did …] [--apply]`, a dry run without `--apply`) or continuously on the PLC service with `PLC_MIRROR_TARGETS=https://plc.directory` (`PLC_MIRROR_INTERVAL_SECONDS`, default 60; refused on a demo directory; the first pass backfills). New `ofc identity check <handle|did>` shows the DNS record, the well-known answer and each directory's copy, and says what is missing. The guide covers the wildcard DNS and Railway domain that make `*.openfederation.net` handles resolvable. Also: `deploy/mastodon-demo/`, the Mastodon at mastodon.openfederation.net that signs people in only through this PDS.
- **Sign-in for other apps: the PDS as an OpenID Connect provider** ([ADR-005](docs/adr/ADR-005-oidc-provider.md), [docs/OIDC.md](docs/OIDC.md), #80). Mastodon, Lemmy 1.0+, GoToSocial and any OpenID Connect client can let people sign in with their account on this server (password, with the usual lockout, status and email-verification rules) or with any other AT Protocol account (Bluesky, another OpenFederation server) on its own server, through the AT Protocol OAuth client this PDS already has; no local account is made for them. Issuer `{PDS_SERVICE_URL}/oidc` with discovery, RS256 JWKS (key stored encrypted, covered by `rotate-key-encryption-secret`), authorization code with PKCE (S256), single-use 60-second codes bound to the browser that started the sign-in, ID token and a 10-minute userinfo access token. `sub` is the DID; `did_slug` is the same DID in a form Mastodon accepts as uid (a DID's colons broke Mastodon's sign-up); `email` only for accounts of this server. Apps are registered by an admin with presets that fill in the redirect URI and print the app's configuration: `ofc oidc add --preset mastodon --app-url …` (also `list`, `setup`, `rotate-secret`, `remove`), new `net.openfederation.oidc.createClient`, `listClients`, `getClientSetup`, `rotateClientSecret`, `deleteClient` (revision 1). An app can be limited to a community's members. New server setting **"Sign-in for other apps"** (`OIDC_PROVIDER_ENABLED`, default off; setup wizard and Admin → Server settings; `getServerSettings` / `updateServerSettings` revision 4): off, every `/oidc` route is 404. Audited: `oidc.signIn`, `oidc.client.create` / `rotateSecret` / `delete`. Migration `migrate-065-oidc-provider.sql` (`oidc_signing_keys`, `oidc_clients`, `oidc_requests`).
- **DIDs are read from several PLC directories** (`PLC_RESOLVER_URLS`). Signing in an account from another server and checking inbound service-auth used to ask one directory each: the external sign-in client asked only plc.directory (so this server's own accounts could not use it), service-auth only `PLC_DIRECTORY_URL` (so Bluesky accounts could not call in). Both now go through an ordered list, by default this server's own directory and then `https://plc.directory`; the first directory that knows a DID answers for it, a directory that is down does not hide a DID another one has, and an outage is reported as a failure rather than "no such DID". `none` keeps the own directory only. Registration is unchanged (`PLC_DIRECTORY_URL` only). Handles under this server's own domain are resolved for sign-in from its database before DNS, so they work before the wildcard DNS record exists. No migration.
- **Import: Slack, attachments, names in text, deleted posts and community invite codes** ([#403](https://github.com/athlon-misa/openfederation-pds/issues/403), follow-up to #86). **Slack:** `ofc community import slack --community <did> --export <zip-or-folder>` brings a Slack workspace export in through the same pipeline as Discord (dry run first, resumable checkpoint, deterministic keys, "Slack member N" by default): channels become forum threads, thread replies become replies, mentions and channel links are rewritten; bots, notices (every `subtype` but plain, `/me`, file-share and thread-broadcast messages), deleted-message placeholders and duplicates are skipped and counted; private channels only with `--include-private-channels`; direct and group messages are never read. The `.zip` is read in place. **Attachments:** images are uploaded from local files inside the export only (DiscordChatExporter `--media`, Slack export files), never from Discord CDN or Slack links, checked by their bytes, up to `--max-attachment-bytes` (default and maximum 1,000,000) and four per post, and linked from the post as `embeds`; everything else is counted by reason in the dry run. New `net.openfederation.forum.importBlob` (revision 1) stores one as a blob of the community's repository (owner or PDS admin; the type must match the file's bytes). **Names typed as plain text** are replaced too, on by default (`--no-plain-names`), with the list shown in the dry run. **Deleted imported posts stay deleted:** `forum.deletePost` (revision 3) takes `community` for the owner to delete an imported post; its key is remembered and `forum.importBatch` (revision 2: `platform: "slack"`, `embeds`, a `deleted` count) skips it on any later run, checkpoint or not. **Community invite codes:** `invite.create` (revision 4) takes `community` (a PDS admin, or the community's owner where the server allows it, below): used at sign-up the code also joins the community, the normal way (open: joined; approval: a join request), once the account is approved; `register` (revision 7) and `registerSelfCustody` (revision 4) report it as `community: { did, status }`, and the sign-up page says so. `ofc ... --invites` now makes these (`--invites-signup-only` for plain codes). Owners who are not PDS admins may make them only when the new server setting **"Community owners may create invite codes"** (`COMMUNITY_OWNER_INVITES`, `true`/`false`; setup wizard and Admin → Server settings) is on: by default off while sign-up is invite-only and on when it is open, on for demo servers; otherwise `invite.create` refuses with `CommunityOwnerInvitesOff`, admins may always, and codes already made keep working. `getServerSettings` / `updateServerSettings` list it (revision 3). `invite.list` (revision 2) shows a code's community. `forum.post` / `forum.thread` revision 4 (`importedFrom.platform` knows `slack`). Migration `migrate-064-import-followups.sql` (`invites.community_did`, `invite_community_joins`, `forum_import_tombstones`). The live Discord bot is still to come.

- **Device signing in the dashboard, and what to do when the device is lost** ([#240](https://github.com/athlon-misa/openfederation-pds/issues/240), [ADR-003](docs/adr/ADR-003-custody-modes.md) decision 14), phases 3 and 4. Your account → Identity & keys has the setting in plain words: what it means, what you are responsible for, what can go wrong and how to undo it, plus what it protects (the server can't write as you), what you give up (nothing can be written while the device is offline; the features that stop working, as the server reports them) and what happens if you lose the device. Flows: turn on (a key made in the browser and locked with a passkey, named in the identity with the 12 words), turn off, a new device taking over with the 12 words or the backup phrase (#238; cancellable by the 12 words for 72 hours), a new key on this device, cancelling an `assisted` switch back by the server's backup key (read from the public directory, with its deadline) and turning it back on, with a warning when the server wrote in between. Custodial accounts, and servers that don't offer it, get an explanation instead of controls; Devices & passkeys says whether this device holds the key. New `net.openfederation.account.getDeviceSigning` (revision 1): policy, custody mode, the flag, the DID's `atproto` key read live from PLC, `state` (`off`, `on`, `resumable`, `switchedBack`) and `features` from one server-side list (`src/repo/device-signing-features.ts`). `submitCommit` now emails the person when it finds PLC naming the server's key again. `@open-federation/sdk/custody`: a passkey store for the device key, recovery-key and rotation helpers, switch-back detection and cancellation, and `trustedHeadKeys` so the device never signs on top of a head it did not sign (see the SDK changeset). Tests show a hostile server can neither forge a commit (the DID and the device reject it) nor silently undo device signing (for `self` it holds no key that can; for `assisted` its switch back is a public, emailed operation the phrase cancels). The dashboard uses `@open-federation/sdk` 0.7.1 and keeps a copy of the key-store format until the SDK release with it. No migration.
- **Demo mode: public demo servers wiped every night** ([docs/DEMO-SERVERS.md](docs/DEMO-SERVERS.md)). `DEMO_MODE=true` (environment only, never a dashboard setting) with `DEMO_RESET_SCHEDULE` (five-field cron, UTC, default `0 3 * * *`): at the scheduled time the PDS answers `503 DemoResetting`, empties every table of its database's `public` schema except `schema_migrations` (`TRUNCATE … RESTART IDENTITY CASCADE`), deletes its local blobs, drops the signing keys cached in memory and exits with code 75 for the platform to restart it (restart policy Always or On Failure); nothing is audited, one line is logged. The reset re-checks everything itself, and the server refuses to start in demo mode when a guard fails: `PLC_DIRECTORY_URL` must not be a production directory (`plc.openfederation.net`, `plc.directory`), `PDS_HOSTNAME` and `PDS_SERVICE_URL` must contain `demo` (or equal `DEMO_ALLOWED_HOSTNAME`), blobs must be local (S3 is refused) in a directory that is not the root, the working or home directory or a parent of one. A demo server defaults, below environment, admin and setup-wizard values, to no invites, automatic approval, no email verification, every custody mode, pen names, device signing and open migration, and starts without SMTP. `getPublicConfig` (revision 7) gains `demo: { enabled, resetSchedule, nextResetAt }`, and the dashboard shows "Demo server — everything is deleted every night at HH:MM UTC" on every page of a demo server. The PLC directory wrapper (`plc-server/`) has the same mode: with `DEMO_MODE=true` and `PLC_PUBLIC_URL` a demo host, it truncates every table but its migration ledger at the schedule and exits 75; unchanged without `DEMO_MODE`. No migration.

- **Device signing, phase 2: profile, contacts, forum, RSVPs, votes, objections and tokens signed on the device** ([#240](https://github.com/athlon-misa/openfederation-pds/issues/240), [ADR-003](docs/adr/ADR-003-custody-modes.md) decision 14). With device signing on, the features that write on the person's behalf no longer just refuse: they work with the device signing. New `net.openfederation.repo.prepareAction` (revision 1) runs one of those methods (`account.updateProfile`, `forum.createThread` / `createPost` / `deletePost`, `calendar.rsvp`, `community.voteOnProposal` / `objectToProposal`, `contact.sendRequest` / `respondToRequest` / `removeContact` / `withdrawRequest` / `block` / `unblock`) up to the write it makes for the person, changes nothing, and returns it unsigned: a commit into their repo, or, for a private community (whose members' content is kept in its repo), the record to sign as its author (`authorSig`, over the record's CID). `submitCommit` (revision 2) checks the signature against the DID's current atproto key as before and runs the method again with the same input, all its checks included, with the device's commit (only on the root it was built on) or signed record in place, then returns the method's answer in `result`; if the method no longer makes that write, nothing applies and its error is returned. Called directly, every such method still answers `DeviceSigningRequired`, and `RepoEngine` still never signs for the account. Contacts: accepting a request from someone with device signing on now works, writing the accepter's side and asking the requester to confirm (an incoming request their device accepts). A delegate's vote still leaves out a delegator with device signing: nothing signs for them. A profile written through `prepareCommit` now reaches community member lists. **Tokens:** `getServiceAuth` still refuses and says to mint the token on the device; `identity.signInAssert` (revision 3) takes `signOnDevice: true` and returns `unsignedDidToken` for the device to sign (without it the account is refused before the challenge is used). **Unavailable while it is on:** external-key claims, the proof in `identity.getPrimaryWallet` (now left out instead of signed by the server's key, which would not have verified), and timeline activity from communities on other servers (the server no longer signs a token as the viewer to ask them). `@open-federation/sdk/custody`: `deviceAction` and a helper per feature, each checking the planned records say what was asked for (and, for a commit, the new tree) before signing; `createServiceAuthToken`; `deviceSignInAssert`, which checks the didToken's claims against the SIWOF message. `account.getDeviceSigning`'s `features` (the list the dashboard shows) now marks profile, contacts, membership records, votes and objections, forum, RSVPs, service-auth and wallet sign-in as available, and lists what stays unavailable: delegated votes, external-key claims, the wallet proof and remote timeline activity. New migration `migrate-063-device-actions.sql` (`pending_device_commits.kind`, `action`, `author_record`).
- **Self-custody accounts move into another OpenFederation PDS without the old one** ([#382](https://github.com/athlon-misa/openfederation-pds/issues/382), [ADR-004](docs/adr/ADR-004-self-custody-move-in.md)). An `assisted` or `self` account whose old PDS refuses every call, or is gone, now finishes the move with the phrase alone: `leavePds`, account created, repository and blobs imported, account active. `com.atproto.server.createAccount` (revision 5) accepts, for a DID that publishes `openfederation_owner`, a proof signed by the DID's first rotation key in place of the old PDS's service auth; the account arrives as `self` (no keys held here), under `MIGRATION_ACCOUNTS=open` or `invite` (with an invite code), never `closed`, and is audited as `account.moveIn` with `method: 'rotation-key'`. A DID that already points here must name the key reserved for it (`SigningKeyNotReserved`). `com.atproto.repo.importRepo` (revision 3) accepts, for such an arrival until it is first activated, a repository signed by the `atproto` key the DID named immediately before the PLC operation that points it here, only when that operation is the latest and was signed by the account's own first rotation key; nothing older, and the #265 rollback guard is unchanged for every other case. `@open-federation/sdk/custody` gains `moveIn`, `downloadBackup` (download one before `leavePds`: the blobs exist nowhere else), `openAccountWithRotationKey`, `signRotationKeyJwt` and `reserveSigningKeyAt`; `copyRepo` takes `backupBlobs` and `allowMissingBlobs`. `docs/HARDENING.md` and the SDK guide describe the way in.
- **Membership records in the member's own repo, so the home server knows every community** ([#385](https://github.com/athlon-misa/openfederation-pds/issues/385)). New record `net.openfederation.community.membership` (`{ community, createdAt }`, rkey = the community's DID, revision 1), the member's side of a membership as a follow is in AT Protocol; the community's own `member` record stays the authority, and a home record it does not confirm is a bookmark. Joining an open community, an approved join request and creating a community (the owner) write it as a signed commit in the member's repo, in the same request as the community-side record; leaving and being removed delete it. **Public communities only:** a member's repo is public, so private communities get no home record and are found through peers as before; when a community turns private the records this PDS holds are removed, and `community.update` returns `membershipRecords: { removed, keptOnDevice, elsewhere }` (revision 5) so the settings page warns that records on other servers stay until their owners delete them. A pseudonym's record is in the pseudonym's repo, never the person's main account. Members from other servers and accounts using device signing get `homeRecord.written: false` and write it themselves: `community.join` returns `homeRecord` (revision 5), `community.leave` returns `homeRecord` (revision 3). `activity.getUserTimeline` reads the caller's membership records first, resolves each community's server from its DID and asks it (confirmed by its `listMine`), so communities on servers that are not configured peers now appear; peers remain the fallback. SDK: `joinCommunity` / `leaveCommunity` (see the SDK changeset). Backfill for existing members: `scripts/backfill-membership-records.ts` (dry run unless `--apply`, idempotent). No migration.

- **Server settings: approve new accounts automatically, and the dashboard's default look.** Two more settings in the setup wizard's Options step and on Admin → Server settings. `ACCOUNT_APPROVAL` (`manual`, the default under both profiles, or `automatic`): when automatic, a new account from `account.register`, `account.registerSelfCustody` or OAuth sign-up is approved when it is created and can sign in and collect pen-name passes straight away; each is audited as `account.approve` with no actor and `via: automatic`. Invite-only sign-up still applies; turning it on approves nobody already waiting (the page links to the people waiting); pen names, accounts moving in and partner sign-ups keep their own rules. `register` and `registerSelfCustody` return `status: 'approved'` in that case (revisions 6 and 3), and the sign-up page says the account is ready. `DEFAULT_APPEARANCE` (`pds-basic`, `openfederation`, the default, or `opennewsrooms`): the dashboard's look for anyone who has not chosen their own, published as `getPublicConfig.appearance.defaultPreset` (revision 6). The dashboard remembers the last default it saw so the first paint already uses it, follows a change once the config loads, and a person's own choice always wins; the Appearance menu offers "Use this server's default look". `getServerSettings` and `updateServerSettings` list both (revision 2).

- **Dashboard: "Open Newsrooms" theme** (Appearance → Theme, preset id `opennewsrooms`). The look of opennewsrooms.com: newsprint paper and ink, Newsreader serif for reading and IBM Plex Mono for navigation, labels and buttons, square corners and ink rules, buttons that turn red on hover, and the site's logo (the red quote mark with "Open *Newsrooms*") in the sidebar, plus its tab icon while the theme is on. Dark mode follows the site's dark sections. Text and controls meet WCAG AA contrast in both modes. The fonts are the website's own files (SIL Open Font License, `web-interface/public/opennewsrooms/fonts/OFL.txt`) and load only while this theme is in use. The default theme is unchanged; the pre-paint script still accepts only listed theme ids.

- **`@open-federation/pseudonym`: in-person links name their context, moves carry a pass, reveals publish across servers** ([#412](https://github.com/athlon-misa/openfederation-pds/issues/412)). In-person proofs are signed in a generic context, `'OpenFederation in-person proof'`, by default, and a presence link names its context as `c=`, so a verifier checks it in that one and a changed `c=` is INVALID; links without `c=` (all made so far) are still read in the stage demo's `'OpenNewsrooms stage challenge'` and keep verifying. The stage demo signs in its own context and now names it in its codes. `moveAccount` / `openAccountForMove` take a `creationToken` for a server that accepts pseudonyms moving in only with one of its own passes (`MIGRATION_PSEUDONYMS=token`). `publishReveal` takes `pseudonymPdsUrl` for a pseudonym that lives on another server than its owner. See the package changeset; the dashboard uses these after the package is released.

- **Dashboard: pen-name follow-ups** ([#412](https://github.com/athlon-misa/openfederation-pds/issues/412)), on `@open-federation/pseudonym` 0.3.1 as pinned. **In-person proofs** are signed in the generic context `'OpenFederation in-person proof'` instead of the stage demo's, and their `/verify` link names it (`c=`); `/verify` checks a word in the context its link names, in the stage context when it names none (every link made so far), and says "Signed for: …" when it is not the generic one; a link whose `c=` was changed checks INVALID. **Pin this server's service DID** with the optional `NEXT_PUBLIC_PDS_SERVICE_DID` (build time, documented in `web-interface/.env.example` and `RAILWAY.md`): when set, the pen-name pages refuse to sign in to or create a pen name on a server at `NEXT_PUBLIC_PDS_URL` whose `describeServer` names another DID; unset, as before. **Publishing a proof works across servers:** a pen name living on another server than the account gets the proof in its own files at its own server, with its own token, and the account at its server, with its token (it said "publish from an app that signs in to both"). **Signing out of a pen name** sends the refresh token in the body as well as the bearer, so servers before the `deleteSession` fix below sign it out too. **Moving a pen name into a server that asks for one of its own passes** (`MIGRATION_PSEUDONYMS=token`; needs `@open-federation/pseudonym` 0.4): the Move screen loads one of that server's passes, from a pass file saved for it or a pass's text, checked against its published keys, and spends it when the move starts; a refused pass changes nothing and the next loaded one can be tried. Moving back to a server that still holds the pen name's switched-off copy needs none.

- **Install on any Linux server or a Synology NAS: prebuilt images, an appliance stack, a one-command installer and guides** ([#405](https://github.com/athlon-misa/openfederation-pds/issues/405), plan items 1–3, 5, 7, 9). **Images:** a new workflow (`.github/workflows/images.yml`) builds `ghcr.io/athlon-misa/openfederation-pds` and `ghcr.io/athlon-misa/openfederation-dashboard` for linux/amd64 and linux/arm64 and pushes them tagged `X.Y.Z`, `X.Y` and `latest` when a `vX.Y.Z` release is published (or by hand for a given tag); pull requests that touch what goes into an image build both platforms without pushing. Both images build on ARM64 (the PDS has no native dependencies). The dashboard gets a production `Dockerfile` (standalone output, only when `NEXT_OUTPUT=standalone`, so the Railway build is unchanged). **Dashboard address at runtime:** the dashboard now reads the PDS address when it runs, from `PDS_URL` (then `NEXT_PUBLIC_PDS_URL`, still inlined at build time, then the development default), served as `/runtime-config.js` and loaded before the app starts, so one image serves any PDS; only plain http(s) addresses are accepted. **Appliance:** `deploy/appliance/` is one Docker Compose stack (PDS, PostgreSQL 15, dashboard, Caddy with automatic HTTPS) keeping the database, uploads, the setup wizard's settings file and certificates in one `data/` folder, with healthchecks, log rotation and memory defaults for a 2 GB server; the first start opens the setup wizard at `https://<PDS address>/setup`, with no secret in its environment. People's names under the handle domain get certificates on demand: the PDS's new `GET /tls-check?domain=` answers 200 only for its own handles, so nobody can make Caddy request certificates for made-up names (the route is not reachable through Caddy from outside). **Installer:** `deploy/install.sh` (download, read, run) checks the system, architecture, memory, disk and ports 80/443, installs Docker Engine and Compose from Docker's repository on Debian and Ubuntu, asks for the addresses and checks their DNS, writes the stack to `/opt/openfederation` with a generated database password, adds swap on servers under 3 GB, opens 80/443 in ufw when active, starts the stack and prints the setup code; it is idempotent and has `--dry-run`. **Synology:** `deploy/synology/compose.yaml` is a Container Manager project using DSM's reverse proxy and Let's Encrypt instead of Caddy. **Guides:** [docs/install/](docs/install/README.md): any VPS, netcup (VPS nano and Lite 1), Hetzner, OVHcloud, IONOS, Contabo, DigitalOcean, and Synology (requirements, click by click, CGNAT, what never to expose). Production no longer warns about `DB_SSL` for a single-label database host such as a Compose service (`postgres`).

- **Dashboard themes and appearance controls:** PDS Basic preserves the original appearance; OpenFederation adds the website’s colors and typography. Theme and light/dark/system preferences persist independently. Dashboard counts link to administration, user filters are shareable, empty/error states give clear guidance, the glossary retains signed-in navigation, and shared page/search layouts adapt to the available space.

- **Dashboard: the proof that names your account, on the signed-out "Use a pen name" page, for Assisted and Self owners.** In the pen name's Prove tab on `/pen-names`, behind "I have decided to reveal that a pen name is mine": the person's account DID (filled in when this browser knows an account the pen name is sealed to: the one this tab created it for, an account whose own pen-name list or passes are kept here, or the dashboard's signed-in account; only DIDs are read) is first checked against the sealed note in the pen name's first public entry, whose opener comes from the pen name's own 12 words, and the account's DID document in the public directory must publish an `openfederation_owner` key. After a specific acknowledgement the person types their own 12 words; the owner key they derive must be that key, or nothing is signed ("These 12 words do not hold this account's key…"). A Custodial account has no such key, and is told to make the proof on the account's Pen names page, signed in, because its server signs that half. The proof is checked here as `/verify` will before it is shown, then offered as a `/verify` link, QR code and file; publishing it into both accounts needs both signed in and stays on the account page. Only the public directory is asked; no request carries any account credentials, and the words are never stored and are cleared once used. No server or API changes.

- **Dashboard: pen names without your login** (fixes a privacy flaw in the pen-name screens below). Creating and using a pen name no longer happens inside the signed-in account area, where following the advice "create it later from Tor" meant signing in to your own account in Tor Browser right before creating the pen name. **Passes are collected automatically:** the first time each month the person is signed in to any dashboard page, the full monthly batch is collected in the background (blinded in the browser; always the full batch the server hands out, never a top-up of what was used); passes expire with the monthly key rotation and are dropped silently; a second browser is told the month was collected elsewhere. **Passes can leave the browser:** "Save my passes to a file" (JSON: format, version, server, the account's DID that new pen names are sealed to, and each pass with its month, key fingerprint and expiry; it warns that anyone with the file can create pen names on this server with it but cannot link them to you) and "Print a pass" (one per page, a QR code plus the text, about 500 characters, with a checksum); afterwards the dashboard offers to remove those passes from the browser. **Two public pages outside the dashboard, like `/verify`:** `/pen-names/new` loads passes from the file, pasted text or a photo of the printed QR code (where the browser can read QR codes; the camera stays blocked) and checks them against the server's published keys, then the same create flow as before; `/pen-names` signs in with a pen name's 12 words or passkey and offers publish, files and backup, the in-person proof, move and end. These pages never load, refresh or send the person's session (the auth store is no longer read from storage when it is created, and a tab that showed them stays that way until reloaded); when the browser holds one they warn: "You are signed in to your own account in this browser. For a pen name nobody can link to you, use a different browser or Tor Browser." The account's Pen names page keeps the passes, links to the public pages with a five-step checklist, and the proof that names the account (which needs both, and says that making it tells the server). No server or API changes.

- **Dashboard: pen-name screens** (Your account & identity → Pen names), generic screens on `@open-federation/pseudonym` for what an application such as OpenNewsrooms shapes into its own workflow. **Passes:** collect this month's blind creation passes while signed in as yourself; they stay in the browser ("N passes left this month"). **Create:** a name, the honest limit in plain words (the server cannot link the pen name to you through its data, but the same browser, network and time can; create it later from another network or Tor for real protection), the confirmation "I understand that this pen name has no recovery…", 12 words made in the browser, shown once and checked, then creation with no credentials at all; the words can be locked on the device with a passkey (named just "Pen name" in password managers). **Use:** sign in as the pen name with its words or passkey into a session of its own (this tab's `sessionStorage`, separate key; the person's token is never sent with pen-name requests and the pen name's never with the person's; signing out of the dashboard signs the pen name out too), publish an authorship claim (only the text's fingerprint, title and link leave the device), see its files, download a CAR backup. **Prove it's yours:** a proof both sign (by the person's own key for Assisted and Self accounts, by this server's key for Custodial ones, and the screen says which), as a `/verify` link with a QR code, a file, or published in both accounts; and an in-person proof of a word someone says. **Move** it to another server with its words, and **end** it for good (accounts deleted, then the DID tombstoned) after a backup offer, its words, a specific acknowledgement and typing its handle. When the server does not allow new pen names (`PSEUDONYMS_ENABLED=false`) there are no pass or creation screens, and the page says existing pen names keep working. New glossary terms: a pen name's 12 words, pass, proof, in-person proof, ending a pen name. No server or API changes.

- **Admin → Server settings: change what the setup wizard set up, without a restart** ([#410](https://github.com/athlon-misa/openfederation-pds/issues/410)). Pen names (allowed, creation passes per month, probation), custody modes offered and offered first, device signing, invite-only sign-up, email verification, moving here (accounts, pen names, communities) and federation peers can be changed by an admin on a new dashboard page, in plain words: what each group means, what changes for people already here and how to undo it, with a confirmation before a change that affects people. Changes apply at once on this server and within 15 seconds on others; turning something off only stops new things (existing pen names, accounts in a mode no longer offered, devices already signing and finished moves keep working). Precedence: environment variable > admin's change > setup wizard's choice > profile default > built-in default; a setting the environment sets is shown read-only ("set by the server's environment"). Values are checked as at start-up, plus the rules between settings (the way offered first must be offered; device signing needs Self or Assisted); one invalid value refuses the whole change. Every change is audited as `server.settings.update` with who, the setting, before and after. New admin-only `net.openfederation.admin.getServerSettings` and `updateServerSettings`, new table `server_settings` (migrate-062). The setup wizard's choices for these settings are now its initial values rather than environment values, so they can be changed on the page; secrets and addresses in the settings file are unchanged. `getPublicConfig`, `describeServer` and `server.getConfig` show the values in effect. For code: these settings moved out of `config` into `runtimeSettings()` (`src/settings/runtime-settings.ts`).

- **Install without being technical: a setup page and a Railway template** ([#405](https://github.com/athlon-misa/openfederation-pds/issues/405), steps 1 and 2). A production server with neither `AUTH_JWT_SECRET` nor `KEY_ENCRYPTION_SECRET` (and no settings file) no longer refuses to start: it starts in **setup mode**, serving only `/setup` and `/health` (every other path answers 503 `SetupRequired`), and prints a one-time setup code in its log. The page asks for that code (wrong guesses limited, a new code after 25), then for the kind of server (community or newsroom/privacy), its addresses (with the DNS records to add, copy buttons and a live check), email (SMTP with a test email, or none with what that turns off), the first admin account, and the sign-up, pseudonym and custody options. It generates `AUTH_JWT_SECRET`, `KEY_ENCRYPTION_SECRET`, `OAUTH_SIGNING_KEY` and `OAUTH_DPOP_SECRET`, saves everything to a settings file on the server's disk (`OPENFEDERATION_CONFIG_FILE`, mode 0600, offered as a download), records completion in the new `server_setup` table (migrate-060) and starts the real server with the new settings without a restart; the admin account is created on that start, its password only ever stored as a hash. Setup is locked for good afterwards; a server whose settings file has gone missing says so and does not offer setup again. Installs configured with environment variables start exactly as before, and an environment variable always wins over the settings file (the file is also read by the CLI and scripts). The Railway template is described in [docs/RAILWAY-TEMPLATE.md](docs/RAILWAY-TEMPLATE.md) and the plain-language guide is [docs/INSTALL-RAILWAY.md](docs/INSTALL-RAILWAY.md). The PDS also answers `/.well-known/atproto-did` for its own handles, so a wildcard DNS record lets other AT Protocol services verify them.

- **Device signing: the server cannot forge a person's records** ([#240](https://github.com/athlon-misa/openfederation-pds/issues/240), [ADR-003](docs/adr/ADR-003-custody-modes.md) decision 14), phase 1. A `self` or `assisted` account can keep its repo signing key on its device: a PLC update signed with the person's phrase names the device's key as the DID's `atproto` key, after which relays and apps reject any commit the server signs. Offered where `DEVICE_SIGNING_ALLOWED` is on (default off, on under the `privacy` profile; in `getPublicConfig` as `identity.deviceSigningAllowed`). `net.openfederation.account.enableDeviceSigning` turns it on only once PLC names a key that is not the server's, `disableDeviceSigning` only once PLC names the server's key again; `getSecurityLevel` reports `deviceSigning`. Writes go through `net.openfederation.repo.prepareCommit` (the commit built with `@atproto/repo`, returned unsigned) and `submitCommit` (signature checked against the DID's current key, read from PLC each time; refused if the repo moved, replayed, expired or from another account), and stay standard AT Protocol commits. While it is on, every server-side write into the person's repo answers `DeviceSigningRequired`: generic repo writes, profile, key claims, contacts, forum, RSVPs, votes, objections, service-auth tokens and SIWOF tokens; community repos are unaffected. `@open-federation/sdk/custody` gains `generateDeviceRepoKey`, `enableDeviceSigning`, `disableDeviceSigning`, `setDeviceRepoKey` and `deviceCreateRecord` / `devicePutRecord` / `deviceDeleteRecord` / `deviceApplyWrites`, which check that the prepared tree holds exactly the device's writes before signing. New migration `migrate-061-device-signing.sql`.

- **Dashboard: account screens people can understand and navigate** ([#404](https://github.com/athlon-misa/openfederation-pds/issues/404)). Settings is now an account area with its own pages and a sub-navigation: Your account (handle, email, password), Identity & keys (who controls your identity, switching mode, Assisted's "lost your 12 words"), Recovery (backup phrase, split among people you trust, with your newsroom, compared side by side), Devices & passkeys (signed-in devices with sign-out, the passkey on this device, set up or forgotten at any time), Identity changes (every change to the identity from the public directory, who made it, and cancelling recent ones), Move to another server, and Pen names. `/settings` redirects to `/account`. Every choice that changes who controls the identity says what it means, what the person is responsible for, what can go wrong and how to undo it, and asks for a specific acknowledgement before it is made (switching mode, sign-up in Assisted or Self, setting up or removing recovery, cancelling a change, moving). The words come from one source, `web-interface/src/lib/copy/glossary.ts`, also shown on a public `/glossary` page and in inline "What does … mean?" explanations; device signing (#240) is described there as coming later, without controls. A Self account's Move page explains why this dashboard can't move it yet instead of starting a move this server can't sign. Status messages carry an icon and words, not colour alone, and the screens work at phone width. No server or API changes.

- **Import a Discord community** ([#86](https://github.com/athlon-misa/openfederation-pds/issues/86)). `ofc community import discord --community <did> --export <dir>` reads DiscordChatExporter JSON files and brings channels, threads and messages into an existing community as forum threads and posts, through the new owner-only `net.openfederation.forum.importBatch`. Dry run unless `--apply`. Posts are written by the community in its own repository, keep their original time and carry `importedFrom` (platform, channel, message, author label, edit time, attachment count); `forum.thread` and `forum.post` gain that optional field (revision 3). Privacy first: authors appear as "Discord member N" unless `--keep-names`, Discord user ids are never sent, bots' messages and private threads are skipped by default, attachments are counted but not copied. Record keys come from the Discord ids, so a re-run creates nothing twice, and a checkpoint resumes an interrupted import. `--invites` creates one single-use invite code per member and writes them to a local CSV; `invite.create` takes `count` (up to 100) and now declares `boundTo` and `note` (revision 2). The sign-up page fills in `?invite=`. New `IMPORT_RATE_LIMIT` (default 30 batches per minute).

- **Cross-server community discovery** (#41). Each PDS publishes its public communities at `/.well-known/openfederation-communities.json`, and `net.openfederation.community.discover` lists them together with those of the servers named in the new `FEDERATION_PEERS` setting, one entry per DID, with DID, handle, display name, short description, member count and home PDS URL. The answer says which servers did not respond; a slow or broken server never fails the request. What other servers send is checked before it is shown: a timeout, a size and entry limit, https and public addresses only in production, and no entry for a community hosted here, so a private community here never appears. Private communities are never in the published list. The older `PEER_PDS_URLS` is still read. How it works, and where a central directory would fit later: [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md#cross-server-community-discovery-41).

- **Dashboard: "Forgot password?"** on the sign-in page leads to a page that emails a reset link. The server could always do this; the dashboard had no way to ask.

- **Activity timelines** ([#42](https://github.com/athlon-misa/openfederation-pds/issues/42)). `net.openfederation.activity.getUserTimeline` returns what is happening across every community the caller belongs to, newest first, with a cursor: new members, join requests (for the owner), proposals, events and forum threads. The caller's PDS reads the communities it hosts from the database and asks each configured peer (`FEDERATION_PEERS`) in parallel, with a service-auth token for the caller, through the new `net.openfederation.activity.listCommunityActivity`. A peer that does not answer within 450 ms is left out and named in the response. Private communities are shown only to their members, decided by the PDS that hosts them. Memberships on PDSes that are not configured peers are not reached. XRPC query parameters declared as arrays now accept a single value.

- **SDK: `discoverCommunities()` and `getUserTimeline()`** (`@open-federation/sdk`). Typed calls for `community.discover` (communities here and on peers, where each lives, which peers answered; no sign-in) and `activity.getUserTimeline` (entries, cursor, what did not answer), so apps need not call raw XRPC. Documented in the [SDK guide](docs/sdk-integration-guide.md).

- **Dashboard: custody screens** ([ADR-003](docs/adr/ADR-003-custody-modes.md)). Settings → Identity custody shows the account's mode and switches to any mode the server allows: a new 12-word phrase is shown once and three words asked back; moving away from `custodial` proves the new keys, other directions are signed in the browser and sent to PLC. It lists changes to the identity in the last 72 hours and cancels one the server's backup key signed, with the phrase from before. An `assisted` account that lost its phrase recovers with a new one after the operator's identity check. Sign-up offers `custodial`, `assisted` or `self` when the server allows more than one and creates the DID in the browser. Admin → Users gains **Verify identity** (emailed code, read back to the operator). The phrase can be unlocked with a passkey on the device instead of typed.

- **Protections against a hostile PDS operator** (#241). The PDS holds the repo signing key and can write as any user; these make it detectable, attributable and short-lived. `@open-federation/sdk/custody` gains `RepoWatcher`: the app records the commits its device makes (`write`, `recordWriteResult` or `recordOwnCommit`) and `check(did)` compares them with the public repository (`com.atproto.sync.getLatestCommit` / `getRepo`), reporting unknown changes with the commit's rev, CID, claimed time, the changed records and the signed CAR; it can check a relay or mirror instead of the PDS, which can lie to the client that asks it. `leavePds` signs, with the person's rotation key, the PLC update that points an `assisted` or `self` DID at another PDS and its signing key, without the old PDS; by default only the person's key stays listed. `copyRepo` imports a repository (public `getRepo` or a saved CAR) and its blobs into a new PDS; `readRepoCar`, `verifyRepoCommit` and `revToTime` read and check commits. `docs/HARDENING.md` adds "When the operator is the risk" and a newsroom self-hosting checklist (proxy and CDN logs, the PLC directory's `LOG_ENABLED`, Postgres logging, backups, Tor); the SDK guide covers watching, leaving and evidence. A `self` account still can't move into another OpenFederation PDS on its own.

- **Optional recovery key for `self` and `assisted` identities** ([#238](https://github.com/athlon-misa/openfederation-pds/issues/238), [ADR-003](docs/adr/ADR-003-custody-modes.md) decision 13). A person can add a second rotation key they hold, directly below their phrase key (`self`: phrase, recovery; `assisted`: phrase, recovery, the server's backup key). With it they sign a new phrase in when the old one is lost; the old phrase can cancel that for 72 hours, so a recovery someone else starts fails while the real person still has their phrase. The PDS never holds the key and takes no part: `@open-federation/sdk/custody` gains `generateRecoveryPhrase`, `deriveRecoveryKey` (its own 12 words, its own derivation path), `addRecoveryKey`, `removeRecoveryKey` and `recoverWithRecoveryKey`, all PLC operations signed on the device. No recovery key stays the default; see also Recovery shares and Dashboard: Recovery above.

- **Recovery shares** ([#238](https://github.com/athlon-misa/openfederation-pds/issues/238), [ADR-003](docs/adr/ADR-003-custody-modes.md) decision 13). `@open-federation/sdk/custody` splits a recovery phrase k-of-n with Shamir's secret sharing (`splitRecoveryPhrase`, `combineRecoveryShares`, `parseRecoveryShare`), so it can be held by people the person trusts, or by their newsroom and others, instead of on paper; no one holder can recover alone. Any k shares give back the exact phrase. Each share carries a format version, the threshold, its index, a split id and a checksum, and prints as 20 words or as an `OFRS:` code for a QR code; damaged shares, shares from different splits, duplicates and too few shares are refused with clear errors. Shares are made on the device and handed over outside OpenFederation; the PDS never sees them. No new dependency. Documented in the [SDK guide](docs/sdk-integration-guide.md#splitting-the-recovery-phrase-among-people).

- **`@open-federation/sdk/custody`: `plcOperationSigner(op, rotationKeys)`** names the rotation key that signed a PLC operation, so a client can tell a change the person made from one the server's backup key made in `assisted`, which the person may still cancel.

### Changed

- Container image jobs (`.github/workflows/images.yml`) time out after 45 minutes.

- **`verifyAuthorSignature` accepts only the author's current atproto key** ([#240](https://github.com/athlon-misa/openfederation-pds/issues/240)). It used to accept any key the DID ever named, so that records signed before a key rotation kept verifying. Under device signing the server's own former key is in that history, and accepting it would let the server sign private-community records the member never wrote. A record signed with a key the DID has rotated away from no longer verifies here; importing a community repository still keeps such records.
- **Dashboard: `/verify` never loads or refreshes the person's session**, like the signed-out pen-name pages: opening a proof link in a browser signed in to the dashboard sends no session or refresh token. Unlike the pen-name pages it does not keep the tab signed out afterwards.

- **Dashboard: `/verify` uses `@open-federation/pseudonym` 0.3.1**, the first release that ships the public verifier. The dashboard's temporary copy of the verifier, the test that kept it equal to the package, and the dashboard dependencies only the copy needed (`@ipld/dag-cbor`, `bs58`) are gone.

- **Dashboard: Explore → Federated uses `community.discover`.** It lists this server's public communities and its peers' together, each marked with where it lives, searches on the server, pages with the cursor, and names the peers that did not answer and why. A peer's community links to its page on the peer's dashboard; without a valid dashboard URL the card says where it is hosted, without a link.
- **Discovery names each server's dashboard.** `/.well-known/openfederation-communities.json` gains an optional `pds.webUrl` (this server's `WEB_UI_URL` origin; left out when unset; still version 1), and `community.discover` entries an optional `webUrl`: this server's for local communities, the peer's for peer ones, kept only when it is an http(s) origin without credentials. The SDK's `DiscoveredCommunity` has it too.
- **`net.openfederation.federation.listPeerCommunities` is deprecated** in favour of `community.discover`. It is still served.
- **Indexes for activity timelines** (`migrate-059-activity-indexes.sql`). Pending join requests, proposals and calendar events, and visible forum threads are indexed by community and creation time, so later timeline pages read only the rows older than the cursor. The indexes are partial and hold only the rows the feed reads.
- **Dashboard: the custody choice at sign-up is unmistakable.** The selected option is outlined and marked Selected, and the button names the mode that will be created.
- **Passkey unlock works with password-manager extensions** (`@open-federation/sdk/custody`, `@open-federation/pseudonym`). The PRF output is read in the forms extensions such as 1Password return it, output shorter than 32 bytes is refused, and the key always comes from a passkey sign-in, as unlocking does. A phrase remembered with an earlier version needs remembering again.
- **Dashboard: phrase entry and passkey unlock say what went wrong.** A typed phrase that is not accepted says why (word count, or a misspelled or misordered word), and a copy pasted with its numbering is accepted. A failed passkey unlock says whether the prompt was cancelled, the passkey cannot unlock phrases, or it did not open the saved phrase.
- **Development without SMTP prints whole emails.** The console copy of an unsent email stopped after 200 characters, which cut the 64-character identity-verification code and left out links that sit only in a button. It now prints all of the text and every link. Production still logs only that an email was not sent.
- **Custody changes and assisted recovery use the login rate limit** (`AUTH_RATE_LIMIT`, 20 per 15 minutes per IP) instead of the creation limit (10 per hour). `identity.prepareCustodyChange`, `finalizeCustodyChange` and `recoverAssistedAccount` check the password like a login, and a single change takes two calls, so the creation limit ran out after a few changes from one address.

### Fixed

- **Demo servers no longer depend on the platform restarting them after the nightly reset** ([docs/DEMO-SERVERS.md](docs/DEMO-SERVERS.md)). The reset used to end by exiting with code 75; after the 16 November 03:00 reset Railway marked one demo PDS crashed and never started it again, although its restart policy was Always, and it stayed down for over a day. The reset now finishes in the same process: after the unchanged guards, `503 DemoResetting` gate, drain, single `TRUNCATE` and blob wipe, it empties every in-memory cache holding data from the deleted rows or from other servers (`src/server/fresh-start.ts`: signing keys, pseudonym pass keys, ActivityPub keys, "Sign in with ATProto" codes, OAuth / service-auth account contexts, DID documents, external handles, partner CORS origins, per-DID service-auth counts, pen-name probation counts, the admin's server settings, repo blocks, activity feeds and federation caches), runs the start-up seeding again (the same function a normal start runs: server settings, bootstrap admin, setup wizard admin) and serves again. Before, a pass key cached in memory outlived the reset, so pen-name passes collected the day before still redeemed. Only when that fresh start fails does it exit with code 75, keeping the gate up until then. The PLC directory wrapper does the same: `@did-plc/server` keeps no cache, so it serves again once its tables are emptied (an in-memory directory is emptied too) and exits only when that fails. Restart policy Always stays recommended, as the fallback.
- **`invite.list` answered 500 whenever there was an invite code**: the database's dates failed the response check against the lexicon. Dates are now datetime strings, and `expiresAt` is left out for a code that never expires.
- **Moving an account or community back right after a move no longer fails with `InvalidSignature`** ([#422](https://github.com/athlon-misa/openfederation-pds/issues/422)). After a move the repo head was still signed by the old home's key while the DID named the new home's, so moving straight back (with no write in between) was refused by the old home's `com.atproto.repo.importRepo` (or `community.migrateIn`). Now `com.atproto.server.activateAccount` and `net.openfederation.community.activate` sign the head with this PDS's key when it is not already: a new commit on the same tree with a later rev, so `records_index` is unchanged and the import's rev check keeps working. Covers pen names, user accounts and communities. Not done for accounts with device signing on (#240): the server never signs for them; their repo verifies once the device signs a commit. The import signature check is unchanged.
- **A community can move back to its old home without an invite** ([#431](https://github.com/athlon-misa/openfederation-pds/issues/431)). With `MIGRATION_COMMUNITIES=invite` (the default), `community.migrateIn` asked for an invite code even when this PDS still held the community's copy from before it moved away. An existing copy now needs no invite, as for pen names; `closed` still refuses.
- **The dashboard on Railway crashed after #426** (`next: not found`): Railway found the new `web-interface/Dockerfile` and built with it instead of its usual builder, without the standalone output that Dockerfile needs. The image's Dockerfile is now `web-interface/Dockerfile.image` (with `Dockerfile.image.dockerignore`), used only by the image workflow and local `docker build -f`.
- **`com.atproto.server.deleteSession` takes the refresh token as the bearer token** ([#412](https://github.com/athlon-misa/openfederation-pds/issues/412)), as AT Protocol clients send it, with no body. It answered 400 `refreshJwt is required`, which was the second 400 in the browser log when a pen name signed out on the dashboard (the pen name's session stayed valid until it expired). `refreshJwt` in the body, as this server's own clients send it, still works and wins when both are there.
- **A pen name moving back to a server that asks for a pass** (`MIGRATION_PSEUDONYMS=token`) is no longer asked for one when that server still holds the switched-off copy it left there: `com.atproto.server.createAccount` answers `AlreadyExists` first, and the mover signs in to that copy, as for any move back.

- **Handles come back in full: the name plus this server's handle domain** ([#411](https://github.com/athlon-misa/openfederation-pds/issues/411)). AT Protocol handles are domain names, and clients match them against the `at://` name in the DID document, but several responses gave only the short name stored here (`elena` instead of `elena.openfederation.net`). Now every response does as the DID document does: `com.atproto.server.createSession`, `getSession`, `refreshSession`, `com.atproto.repo.describeRepo`, the pseudonym session, registration (`account.register`, `partner.register`, `registerSelfCustody`), profiles, wallets (`getPrimaryWallet`, `listWalletsPublic`, `resolveWallet`, `resolveByKey`), admin lists (`account.list`, `listPending`, `approve`, `reject`, `updateRoles`, `invite.list`, `audit.list`, `listExportSchedules`), account and community exports, communities (`create`, `get`, `listAll`, `listMine`, `discover` and the published `/.well-known/openfederation-communities.json`), members of this server in `listMembers`, `listJoinRequests` and activity entries, contacts, and the OAuth account's `preferred_username`. The bootstrap admin, which has no PLC identity, is named the same way (`admin` plus the domain), the name `resolveHandle` already answered to. Handles that are not this server's short names are returned as they are: an external account's own handle, its `plc-…` placeholder, a DID, or a member handle another server wrote into a record. Inputs take either form: registration (`account.register`, `partner.register`, `registerSelfCustody`, OAuth sign-up and its availability check), OAuth sign-in, `approve` / `reject`, `initiateRecovery`, `community.migrateIn`, WebFinger `acct:` and the admin account search (sign-in, password reset and `resolveHandle` already did). Lexicons: the input descriptions of `account.register` (revision 5), `registerSelfCustody` (2) and `community.migrateIn` (4). Short names stay what is stored, in the access token and in audit entries. **For apps:** `user.handle` from the SDK is now the full handle; show the short name with `displayHandle()`, and key stored data by DID, not handle.
- **`@open-federation/pseudonym` was published without its code.** The release built the other packages but not this one, so versions 0.1.0 to 0.3.0 contain only `package.json` and the README. The release now builds it, and every published package refuses to publish (`prepublishOnly`) when its built files are missing.
- **`com.atproto.repo.getRecord` answered 500 for a private community's record** to someone outside it: the guard's `RepoNotFound` is not an error that method declares. It now answers `RecordNotFound` (404), exactly like a record that does not exist. Nothing leaked; the error was the wrong one.

- **Signing in with the full handle failed.** Accounts store the short handle, and AT Protocol clients send the full one (`elena.openfederation.net`), which matched nothing. Sign-in and the password-reset request now drop this server's own handle domain, in any letter case; another server's domain is left alone.
- **Custody changes and the server's `assisted` recovery keep a recovery key** (#238). `identity.prepareCustodyChange` / `finalizeCustodyChange` rebuilt the rotation keys as the phrase key alone (`self`) or the phrase key and the server's key (`assisted`), so a change between the two dropped any other key the person had listed; `identity.recoverAssistedAccount` did the same when replacing a lost phrase key. Both now keep the person's other keys directly below their phrase key. A change to `custodial` still lists only the server's key. The dashboard's identity history no longer says a change not signed with the phrase was "signed by this server": it may be the person's recovery key.

- **`federation.listPeerCommunities` checks what peers send**, as `community.discover` does: entries need a real DID and handle, are public only, have known values and cleaned text, and a peer can't list a community hosted here. A peer's own name and address come from the configured peer list, and its web link is kept only when it is http(s); the dashboard's explore page also builds links only from http(s).
- **Deleting an account that had created or revoked a partner API key failed.** The key's `created_by` / `revoked_by` referenced the user with no delete rule; they are now cleared and the key kept (migration 058).
- **`net.openfederation.oracle.listCredentials` answered 500 whenever it found a credential.** It returned the database's timestamps as Date objects, which the lexicon's output check refuses; `createdAt` and `lastUsedAt` are now datetime strings, and a credential never used has no `lastUsedAt`. Found while checking on-chain governance against a local Ethereum node (#76): tests now start anvil when Foundry is installed and check the oracle flow and `asEthersSigner()` transactions on it (#78), with an opt-in Solana devnet test (`SOLANA_DEVNET_TEST=1`).

- **ActivityPub discovery, checked with real AP software** (#80). Tests now discover a community with Fedify (WebFinger, actor, key, inbox and outbox), expand the actor with jsonld.js and validate NodeInfo against the published 2.1 schema; `AP_LIVE_TEST=1` runs the same checks read-only against production. They found three faults:
  - WebFinger sent no `Access-Control-Allow-Origin`, which RFC 7033 requires, so browser-based clients could not resolve a community. It now sends `*`, as do the NodeInfo documents and the ActivityPub actor and collections.
  - The actor's linked-application attachments (`PropertyValue`) used terms its `@context` did not define, so JSON-LD software such as Fedify dropped them. The actor now declares the schema.org terms Mastodon uses.
  - The actor's `url` and the WebFinger profile-page link pointed at `/communities/{did}` on the PDS, which serves no such page. They now point at the web UI (`WEB_UI_URL`) and are left out when it is not set.

## [0.6.0] - 2026-11-12

### Added

- **Custody modes, step 5b: person-signed records** ([ADR-003](docs/adr/ADR-003-custody-modes.md), decision 11). A record can carry `ownerSig`, the person's owner-key signature over the record's CID (without `ownerSig`), DID and collection, which the PDS cannot produce. `net.openfederation.identity.verifyRecord` says whether a record hosted here is person-signed; the SDK signs (`signRecord`, `signRecordWithPasskey`) and verifies (`verifyOwnerRecord`); the server's check is written independently and tested against it, including records with file references. The authorship claim lexicon declares `ownerSig`. With this, all five steps of ADR-003 are built.

- **Custody modes, step 5a: reveal bundles v2** ([ADR-003](docs/adr/ADR-003-custody-modes.md), decision 8). A bundle's owner side names the key that signed, `openfederation_owner` (the person's own key; raw or passkey signature) or `atproto` (the PDS-held key, as before). Online, the verifier confirms the key under that name in the owner's DID document and reports `ownerAttestation`: `person` or `pds-held-key`; `ofc pseudonym verify` words its verdict accordingly. `createRevealBundle` makes v2 bundles and takes an optional `ownerSigner` so assisted and self accounts sign themselves; v1 bundles still verify, as the PDS-held key. The link record gains optional `ownerKeyRef` and `ownerSignature`.

- **Custody modes, step 4b: recovery for `assisted` accounts** ([ADR-003](docs/adr/ADR-003-custody-modes.md), decision 10). `identity.recoverAssistedAccount`: after an identity verification (one per recovery), the password and proof of the new keys, the server signs with its second-priority key an update that puts the person's new keys first. Whenever the server signs a PLC update for an `assisted` account, here or through `signPlcOperation`, the account is emailed with the 72-hour deadline; the person's own key can cancel it in that window (SDK `buildCancelOp`), so a recovery started by someone else fails while the real person still has their phrase.

- **Custody modes, step 4a: changing modes in every direction** ([ADR-003](docs/adr/ADR-003-custody-modes.md), decision 5). `identity.prepareCustodyChange` / `finalizeCustodyChange`. From `custodial` the server signs the update after proof that the user holds the new keys; in every other direction the user signs with their rotation key and submits it to PLC, so a password alone never hands the identity to the server. The mode changes only once PLC shows the update; `self` drops the server's key shares, and moving towards the server makes it a new key. Finalize is idempotent and emails the account.

- **Custody modes, step 3: sign-up for `assisted` and `self` accounts** ([ADR-003](docs/adr/ADR-003-custody-modes.md), decision 4). `net.openfederation.account.registerSelfCustody` registers a DID whose genesis operation the client already put in PLC, checked against the mode (rotation keys by priority, signed by the user's key), this server, the handle, the reserved signing key and an owner key; same rules as `register`. `account.reserveCustodyKey` makes the second rotation key for `assisted`, kept afterwards as vault shares 2 and 3 (migration 057; the reservation table is included in `KEY_ENCRYPTION_SECRET` rotation).

- **Custody modes, step 2: `@open-federation/sdk/custody`** ([ADR-003](docs/adr/ADR-003-custody-modes.md), decisions 3, 7, 9, 12). A separate SDK entry point, kept out of the `/sdk/v1.js` bundle: phrase → rotation and owner keys, did:plc genesis and custody-change operations (the user's key first, the PDS's second in `assisted`), owner signatures in `raw` (secp256k1 or P-256) and `webauthn` (passkey) formats, and passkey unlock of the phrase in the same blob format as `@open-federation/pseudonym`. The server gets its own `verifyOwnerSignature`, written independently and tested against the SDK.
- **Custody modes, step 1** ([ADR-003](docs/adr/ADR-003-custody-modes.md)). Every account has a `custody_mode`: `custodial` (registered accounts and those that moved in), `self` (pseudonyms), or none (external accounts, the local admin); migration 056 sets it for existing accounts. An installation's policy comes from `OPENFEDERATION_PROFILE` (`community` / `privacy`) and `IDENTITY_CUSTODY_ALLOWED`, `IDENTITY_CUSTODY_DEFAULT`, `PSEUDONYMS_ENABLED`; invalid values stop the server at start-up. Custodial sign-up (register, partner register, OAuth, moving in) is refused with `CustodyModeNotAllowed` when the policy excludes it; with pseudonyms switched off, new pseudonyms are refused and existing ones keep working. `getPublicConfig` publishes the policy (`identity`), `getSecurityLevel` reports `custodyMode`, the vault endpoints refuse `self` accounts and `pseudonym.signLink` refuses `assisted` and `self` accounts (`SelfCustodyAccount`). `assisted` and `self` accounts can't be created yet; that comes with the next steps.

- **Dashboard: Move screens** (#268). "Move account" in Settings and a "Move" tab on a community (owner, did:plc) run the existing move flows from the browser, step by step: check the new server's published policy (explaining `invite` and `closed` before anything starts), copy the repository and files, refuse to change the DID until the new server holds the exact commit this server serves, then sign the PLC update (the emailed code for an account, the community's primary rotation key, used only in the browser, for a community). A failure before that step says nothing changed.
- `com.atproto.server.describeServer` and `com.atproto.sync.getLatestCommit` (AT Protocol standard). `net.openfederation.server.getPublicConfig` now also reports the community move policy and the PLC directory URL.
- The PLC directory server accepts POST from browsers (CORS), so a client can submit an operation signed with the DID's own rotation key.
- **Owners can delete their account here** (#269): standard `com.atproto.server.requestAccountDelete` (emails a code) and `com.atproto.server.deleteAccount` (password + code; a pseudonym proves it with an owner-key JWT instead). Allowed for an active account or a deactivated copy whose DID names another server, which is how the copy left behind by a move gets removed without an admin. Refused for a deactivated account the DID still names here, and for suspended or taken-down accounts. A community's owner on another PDS already removes a moved copy with `community.delete` through service auth; now tested.

- **Takedown policy** ([docs/FAIR-USE.md](docs/FAIR-USE.md)), the same for accounts and communities. A takedown is `standard` (the server's rules were broken) or `hard` (evident illegal content), and needs a reason. Standard: hidden at once; the owner is emailed a private link that downloads the repository as a CAR file plus its blobs, valid for 30 days; a reminder goes out 7 days before; then the data is deleted. Hard: hidden, no owner export, kept unchanged for 90 days, then deleted. New `net.openfederation.admin.takedown` (tier, reason, optional deadline, optional `notify: false`; also changes the tier or deadline of a takedown in place) and `admin.reverseTakedown`, which also lifts community takedowns for the first time. A daily sweep sends reminders and deletes what is due. Migration 054.

### Changed

- **Custody tiers say what they are** (#239). Every tier was and is custodial: this PDS holds shares 2 and 3 of each user's rotation key, enough to rebuild it. `getSecurityLevel` now names the tiers `custodial` / `escrow-recorded` / `key-exported` (was `standard` / `enhanced` / `self-custodial`) and reports `pdsHoldsRotationKey`. `vault.exportRecoveryKey` now hands over the rotation key itself, a working backup to sign PLC operations and move without this server, instead of share 2, which was useless alone because share 1 (the "device share") was never kept; each identity verification allows one export, and the account's tier is updated too (it stayed at 2). `registerEscrow` says the share stays here (`shareStoredHere: true`). The split no longer records a device share. Real self-custody (no rotation key on the PDS) remains the planned `self` custody mode.

- **Who may verify an attestation.** A public attestation in a public community stays verifiable by anyone. A private attestation, or any attestation in a private community, is verifiable only by community members, its subject, PDS admins, and whoever the subject gave a viewing grant; anyone else gets the answer for an attestation that does not exist. `attestation.verifyCommitment` was open to everyone and now needs that standing (signed in here or by service auth). Viewing grants can now be created for any attestation in a private community, not only private ones, and a grantee sees through `verifyAttestation` only the fields the grant names; `disclosure.redeemGrant` works for such unencrypted claims too.
- `community.checkMigration` no longer shows an importing community's progress to anyone who knows its DID: only the owner (signed in here or by service auth), an admin, or the new `progressCode` that `community.migrateIn` returns (pass it as `code`). Migration 055.

- A takedown no longer requires a prior export (`ExportRequired` is gone from `community.takedown` and `updateSubjectStatus`); the export window replaces it. Both endpoints now apply a standard takedown.
- `community.export` and `account.export` refuse the owner during a hard takedown (`TakenDown`); admins can still export.
- `community.delete` now also removes the community's blobs.
- Dashboard: takedowns of accounts and communities open one dialog to choose standard or hard, with a required reason and, for hard, an option not to notify the owner. Takedown is offered for active and suspended subjects alike (no suspension first), communities can have a takedown reversed, and suspending a community takes an optional reason.

### Fixed

- `account.listPending` failed with a 500 whenever a sign-up was pending (rows used database column names instead of the lexicon's `createdAt`).

- **Private communities answer "not found" everywhere.** An outsider now gets the same status and error for a private community as for a DID that does not exist, on every endpoint that takes a community or repository DID. Before, about twenty endpoints confirmed a private community existed: owner and member checks (`403 Forbidden` / `NotMember`) and status checks ran before the privacy check (community update, delete, export, activate, markMoved, getMovedKeys, listJoinRequests, leave, removeMember, roles, governance, delegation, applications), and identity reads answered `RepoNotFound` where a missing DID gets an empty or endpoint-specific answer. `tests/api/private-community-not-found.test.ts` compares the two answers for every such endpoint, taken from the lexicons, so new endpoints are covered.
- Seventeen lexicons now declare the errors their access checks return (`NotFound`, `NotMember`, `Forbidden`); an undeclared error was turned into a 500, so for example a vote on a community that does not exist failed with a server error.
- `community.verifyAttestation` for a community on another PDS always failed with a 500 (its `remote` and `pdsUrl` fields were not declared). A DID that resolves nowhere now answers `NotFound`.

- `community.export` always failed with a 500: its response carried a `$type` field its lexicon does not declare, so output validation rejected it.
- **ActivityPub actors now pass Mastodon's checks.** `/ap/actor/:did` had no `inbox` or `outbox`; ActivityPub requires both, and Mastodon silently drops an actor without an inbox. The actor now names `/ap/actor/:did/inbox` and `/outbox`, which serve empty collections; deliveries to the inbox get `405`, since the PDS still processes no AP messages.
- `/.well-known/webfinger` advertised an `application/activity+json` link for every DID, pointing at the bare service URL when there was no actor (every user, and communities without linked applications, or suspended). It now appears only when an actor exists.
- `/nodeinfo/2.1` listed `atprotocol` in `protocols`, which the NodeInfo 2.1 schema does not allow; it now lists `activitypub` there, declares AT Protocol under `metadata.protocols`, and is served with the schema's profile content type.
- `community.verifyMembership` answered `role: "member"` for owners and moderators: it read a `role` field that member records stopped carrying with RBAC. It now resolves the member's role record.

## [0.5.0] - 2026-11-11

### Security

- **Takedown covers blobs and public identity reads**: `sync.getBlob`, `/blob/:did/:cid`, `account.getProfile`, `identity.listExternalKeys`, `getExternalKey`, `listWalletsPublic`, `getPrimaryWallet` and `getDidAugmentation` refuse a taken-down account (`RepoTakendown`) to everyone but an admin, and hide private communities from outsiders.
- **Security headers on the dashboard and PLC directory**: the admin dashboard sent none and could be framed (clickjacking); it now sends `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, a referrer policy, a permissions policy and HSTS. The PLC directory sends `nosniff`, `X-Frame-Options` and HSTS. Neither the PDS, the PLC directory nor the dashboard advertises its framework any more.
- **Key claims need proof on every route**: `setExternalKey` keeps the claim's proof in the record; `importRepo` indexes only claims whose proof verifies for that DID (claims made before this change are dropped on import and must be made again); key claims can no longer be written into a community repository.
- Callers from other PDSes (service auth) can no longer provision wallets, link wallets or set a primary wallet here: those create rows for an account this PDS does not hold.
- **Vulnerability reporting**: `SECURITY.md` names the maintainer (Resonator Foundation), both reporting channels (private GitHub advisory form, now enabled, and security@openfederation.net), response and fix timelines, the support period (1.x until at least 11 November 2031) and scope including dependencies. Each PDS serves `/.well-known/security.txt` (RFC 9116); `SECURITY_CONTACT` adds the operator's own contacts.
- **Only the proposer can amend a proposal** (`NotProposer`). Any holder of `community.governance.write` could amend any open proposal, replacing its content under the proposer's name, clearing its votes and restarting its clock, as often as they liked.
- **`KEY_ENCRYPTION_SECRET` can be rotated**: with `KEY_ENCRYPTION_SECRET_PREVIOUS` set, keys still under the old secret keep opening, and `scripts/rotate-key-encryption-secret.ts --apply` re-encrypts every stored key (11 columns in 10 tables) under the new one, upgrading legacy-format keys on the way. Dry run by default; unreadable keys are listed, never changed. Procedure and the rest of the operator hardening guide: `docs/HARDENING.md`.
- **Supply chain in CI**: every PR now builds the production Docker image, the dashboard, the Matrix bridge and the SIWOF demo; production dependencies of all five projects are audited, failing on any high or critical advisory not accepted (with a reason and review date) in `.github/audit-allowlist.json`; a CycloneDX SBOM per project is kept as a build artifact and attached to each GitHub release.
- **OAuth tokens and account status**: OAuth tokens no longer carry the account's PDS roles (an admin signing in to a third-party app no longer gives it admin powers; admin work needs a direct session). Every credential is refused for `pending` and `rejected` accounts (`AccountNotApproved`), which an OAuth sign-up could previously use before approval, and the deactivation check now covers service-auth tokens of local accounts.
- **No recipient addresses in failure logs**: a failed or retried send is logged by purpose and the SMTP error, with any email address in the error text replaced by `<redacted>`; the recipient stays in the deliveries table only.
- **No personal data or live links in logs**: with no SMTP configured in production (`ALLOW_NO_EMAIL=true`), an unsent email is logged by purpose only, not recipient, subject and the start of its body (which could hold a working reset or verification link); development still prints the message. OAuth sign-in is logged by account DID only, without the IP address.
- **Production start-up checks**: with OAuth on, production refuses to start without `OAUTH_SIGNING_KEY` (a generated key changed on every restart, invalidating every OAuth token and differing between instances); it warns when `REDIS_URL` is unset (OAuth replay protection per process) and when `DB_SSL` is off for a database that is not local or on a private `*.internal` network. The error prints a command that generates the key.
- **Access tokens no longer carry the email address.** The email in a request's auth context now comes from the account row that is already read on every request (for the token version), so it is also current after a change. Tokens issued before still verify; their `email` claim is ignored.
- **Build pinning**: GitHub Actions are pinned by commit SHA (Dependabot proposes security fixes for them); Railway installs with `npm ci` from the lockfile instead of `npm install`.
- **Repository integrity**: writes to one repository are serialised, a commit only lands if the root it was built on is still current, and `records_index` is updated in the commit's own transaction. Two parallel writes could previously leave the tree pointing at deleted blocks.
- **Admin identity-verification codes** can no longer be redeemed as password-reset tokens (`password_reset_tokens.purpose`, migration 046).
- **Community roles**: a member with `community.member.write` cannot assign a role whose permissions they do not hold, nor the owner role by `roleRkey`; owner checks use `communities.owner_did` everywhere (membership endpoints still read `created_by`, which is NULL for a community that moved here).
- **Suspension and takedown are enforced**: a taken-down repository (account or community) is not served to anyone but a PDS admin (`RepoTakendown`, `CommunityTakenDown`); a suspended or taken-down community accepts no writes (`CommunitySuspended`), including through the generic `com.atproto.repo.*` endpoints, and cannot be deleted by its owner; marking a copy `moved` no longer overwrites either status; lifting a suspension restores the status it replaced (`prior_status`, migration 047). A suspended or taken-down account is refused on every XRPC method whatever credential it presents.
- **Refresh tokens**: replaying any token a session has rotated away, however long ago, revokes every session (`session_rotated_tokens`, migration 048). Previously only the immediate predecessor was recognised.
- **Sessions are ended everywhere they should be**: password change, password reset, recovery, "revoke all sessions", suspension, takedown and detected refresh-token replay now also end OAuth grants.
- **Login lockout** counts an attempt before verifying the password, so a burst of parallel guesses no longer gets one try each; it applies to every endpoint that asks for the password (`changePassword`, `wallet.finalizeTierChange`, `signPlcOperation`, new error `AccountLocked`) and to the OAuth sign-in. The OAuth provider's sign-in, sign-up and reset forms get the auth and registration rate limits. The global rate limiter now runs before authentication work.
- **Service auth**: an inbound token must name the method it is for (`lxm`), may not be valid for more than an hour, and cannot be replayed by re-encoding its signature. `getServiceAuth` no longer mints tokens addressed to this PDS. A caller from another PDS cannot upload blobs without a community here, store custodial secrets, or create a community.
- **Community migration**: blobs pulled from the old PDS are stored only if they hash to their CID; pulls are size-limited as they are read, time out, refuse redirects and (in production) require a public HTTPS host; a junk key bundle from the old PDS no longer blocks activation; a repeat `migrateIn` re-checks the handle; `checkMigration` answers for a live community only to those who may read it.
- **Governance**: role create/update/delete go through governance; vote, objection and decision records cannot be hand-written into a community repo; an imported repository's votes and objections against a community the importer is not a member of are not indexed; `importRepo` refuses a repository older than the one already here (`RepoRollback`); a delegation stops counting when the delegator can no longer vote; a PDS admin who is not a member can no longer propose, vote, object, amend or delegate.
- **Private communities**: `getDelegation`, `listApplications`, `verifyAttestation`, `listMembers` and `myCapabilities` answer outsiders with `NotFound`; a private community created without `joinPolicy` defaults to `approval`; `community.create` validates `visibility` and `joinPolicy`; an RSVP must be for an event of the community the caller was checked against.
- `net.openfederation.identity.externalKey` records can only be written by `setExternalKey`, which demands proof of the key.
- **External sign-in**: an account that is not `approved` here cannot sign in through its home PDS; the handle from the DID document is used only if it is a real domain, resolves back to the DID, is not under this PDS's handle suffix and is free. The SDK login redirect accepts `code_challenge`, and the SDK sends one, so a callback code can only be redeemed by the tab that started the login.
- **Outbound requests**: handle resolution only fetches real domain names, checks the resolved addresses and refuses redirects; `partner.verifyKey` does the same in production and no longer returns low-level fetch errors; the private-address check recognises hex-form IPv4-mapped IPv6.
- **Pseudonyms**: no audit entry is written when a pseudonym is named in an entry's metadata, nor in `vault_audit_log`; instance roles cannot be granted to a pseudonym.
- Viewing grants: `grantedFields` must be a non-empty list when given, and an unreadable restriction discloses nothing. The EVM proof adapter no longer reports a transaction verified when its confirmation depth could not be read, and never includes the RPC URL in an error.
- **Partner keys** no longer stand in for the partner. A key with a registered ticket key (`partner.createKey { ticketPublicKey }`) requires a single-use registration ticket signed by the partner's backend and naming the account (`createPartnerTicket` in `@open-federation/sdk`; errors `TicketRequired`, `TicketInvalid`; migration 052). A key without one still registers accounts, but they are `pending` with no session until their email address is verified, which approves them.
- **Private community content**: forum threads, forum posts and RSVPs of a private community are stored in the community's own (member-only) repository, carrying `author` and the author's signature (`authorSig`), not in the author's public repository. A community that becomes private takes its existing member content with it. Votes and objections in a private community are kept there too, and so are the votes of a community's open proposals when it becomes private; votes on proposals already decided stay where they were. Public communities are unchanged.
- **Commitment salt** is no longer returned by the public `attestation.verifyCommitment`; it comes with a full disclosure as `disclosure.redeemGrant().commitmentSalt`, so a guessable private claim cannot be confirmed by trying each possibility.
- **Attestation issuance policy**: a role may carry `attestationTypes`, limiting which kinds of attestation its holders may issue and revoke (`AttestationTypeNotAllowed`). Roles are governed, so in a community that decides by vote the policy changes by proposal while issuing within it needs none; attestations are accordingly no longer on the default protected list.
- A governance proof for a chain with no configured adapter is answered `verified: false` (`verificationMethod: 'none'`) unless the operator sets `ORACLE_TRUST_UNVERIFIED_PROOFS=true`.
- **Wallet signing consent is the user's**: `wallet.grantConsent` no longer grants anything (`UserApprovalRequired`). A dApp calls `wallet.requestConsent` and sends the user to `approveUrl`, a page on this PDS that cannot be framed, where they approve with their password (`approveConsentRequest`, same lockout as login); the dApp polls `getConsentRequest`. A consent lasts 1 hour by default, at most `WALLET_CONSENT_MAX_HOURS` (24). It names what it covers: `signTransaction` signs only to its `allowedContracts` (Solana: programs), moves no value unless it sets `maxValuePerTx`, and stops at `maxTotalValue`; `wallet.sign` refuses a sign-in message for any domain but the dApp's (`OutsideConsentScope`). Migration 053; consents granted before it keep signing messages and sign no transactions. SDK: `wallet.requestConsent`, `getConsentRequest`, `waitForConsent` replace `grantConsent`.
- A governance proof is bound to the community's own contract: `submitProof` needs `governanceConfig.contractAddress`, refuses a proof for another chain or contract, and records the community's address.
- An author signature on community content verifies against any signing key the author's DID has used, so rotating a key no longer invalidates earlier posts.
- The SDK's ATProto login must now be bound to the browser that starts it: `/auth/atproto` refuses a request without `code_challenge`.
- Dependencies: express 5.3, body-parser 2.4, path-to-regexp 8.4, proxy-addr 2.0.8, express-rate-limit 8.7, nodemailer 10.4; web UI on Next.js 16.4.6.

### Fixed (review follow-up)

- An `OAUTH_SIGNING_KEY` with a `"use": "sig"` member no longer triggers the OAuth library's "private JWK with a use property will be rejected" warning: `use` is dropped before the key is loaded. Same key, so no OAuth session is invalidated.
- `wallet.listConsents` failed (500) for any user with a consent: it returned a `revokedAt` field its lexicon does not declare.
- A second "Sign in with ATProto" account could not be created (`users.email` stored `''` under a UNIQUE constraint; now NULL, migration 049) (#274).
- Password-reset and recovery emails linked to pages that did not exist; the PDS now serves `/reset-password` and `/recover` (#275). SMTP connections have timeouts.
- Migrations are applied once and recorded in `schema_migrations`, under a lock, where every start used to re-run all of them (#276). `migrate-038` no longer shifts timestamps when re-applied.
- The server drains in-flight requests on SIGTERM/SIGINT before closing the database pool (`SHUTDOWN_TIMEOUT_SECONDS`, default 20) (#277).
- Background jobs keep their schedule in the database (`scheduler_runs`, migration 050) and run one at a time across processes; `MIGRATION_CLEANUP_DAYS` of 25 or more no longer turns the sweep into a tight loop (#278).
- Registration refuses a taken handle, taken email or bad invite before registering a DID, and removes the account again if its keys or repository could not be created (#279). Account deletion also removes rotation-key shares, wallet links, custody rows and OAuth grants.
- Wallets: a wrapped secret is stored per wallet, not per chain (migration 051; `getCustodialSecret` takes `walletAddress`, new error `WalletAddressRequired`); a custodial wallet cannot be unlinked while the server holds its only key (`CustodialWallet`) (#273).
- `listProposals`, notification and friend-of-friends pagination skipped or repeated items (#283). A malformed notification cursor is a 400.
- Forum thread and post lists failed on the second page outside UTC and skipped items sharing a timestamp; cursors are now exact. `calendar.listEvents` and `calendar.listRsvps` take `limit` and `cursor` (the first used to stop at 200 with no way to continue; the second was unbounded) (#283).
- Contacts: accepting a request several times at once, or again after an interrupted attempt, creates one contact record per side; blocking someone already blocked writes nothing; a contact request must name an account on this server (`NotFound`) (#282).
- `@open-federation/sdk` SIWOF verification looks up `did:plc` issuers in OpenFederation's directory as well as the public one when `plcUrl` is not given, and no longer waits indefinitely on a directory that does not answer (#286).
- `account.approve` / `account.reject` given several identifiers act only if they name the same account; visibility and join-policy changes are audited; a failed `admin.deleteAccount` is recorded as failed (#287).
- Governance settings: `quorum` must be an integer, `proposalTtlDays` 1–365, `timelockHours` at most one year (#281). Concurrent approvals of one join request create one member record (#282).
- XRPC router: unknown names such as `constructor` are 404, not 500; a procedure is refused on GET (405); a query's parameters are validated whichever verb carries them (#288).
- Four lexicons that were not valid AT Protocol lexicons (inline nested objects) are, so `npm run build:lexicon` works again; the removed `community.transfer` is gone from the CLI and the lexicon package (#280).
- Deploy: the container runs as `node`; `docker-compose.yml` passes the variables production startup requires; the PLC server refuses to run in memory on a deployment unless `PLC_ALLOW_IN_MEMORY=true` (#285).

### Changed (review follow-up)

- `refreshSession`: two requests presenting the same current token within `REFRESH_REUSE_GRACE_SECONDS` (default 10, `0` disables) both succeed, the second with a session of its own, so two tabs no longer log each other out (#272).
- `com.atproto.server.getSession`, `net.openfederation.server.getPublicConfig`, `federation.listPeers`, `federation.listPeerCommunities`, `partner.listKeys` and `account.export` are declared as queries (they were declared as procedures and called with GET).
- `@open-federation/sdk` `register()` returns `RegisterResult`: with no ticket the user is not signed in and `emailVerificationRequired` is true. `calendar.rsvp` replaces a person's earlier RSVP for the same event where it used to add another record.
- `@open-federation/sdk`: refresh is coordinated across tabs and a transient failure no longer signs the user out; `wallet.unlockTier2` unlocks wallets upgraded from Tier 1 and takes `walletAddress`; `wallet.upgradeToTier` to Tier 3 requires `tier2Passphrase` and returns the unwrapped secret; the ethers signer signs bytes as bytes; `resolveWallet` works signed out. The admin dashboard and `ofc` likewise keep the session on a transient refresh failure, and `ofc` always writes its session file with mode 0600.

### Added

- **Pseudonyms**: anonymous accounts the owner can reveal later (public link record, private file, or in person). Creation uses blind tokens collected monthly (`net.openfederation.pseudonym.getTokenKeys`, `collectTokens`, `createAccount`, plus `com.atproto.server.reserveSigningKey`), so the PDS cannot link a pseudonym to its owner. Phrase login via `getLoginChallenge` + `createSession`; owner-side `signLink`. New record lexicons `net.openfederation.pseudonym.link` and `net.openfederation.authorship.claim`.
- `@open-federation/pseudonym` package (`packages/openfederation-pseudonym`) and `ofc pseudonym verify | presence-challenge | verify-presence` (offline verification; exit code 2 means signatures are valid but the owner key was not confirmed).
- Env vars `PSEUDONYM_TOKENS_PER_EPOCH` (20), `PSEUDONYM_PROBATION_DAYS` (7, `0` disables), `PSEUDONYM_PROBATION_DAILY_WRITES` (20).
- Migration `scripts/migrate-041-pseudonyms.sql`.
- **Account migration, first step** (#261): `com.atproto.server.createAccount` imports an existing DID as a deactivated account, with proof of control by a JWT signed by one of the DID's PLC rotation keys (so far pseudonyms only); `com.atproto.server.checkAccountStatus` reports import progress. `reserveSigningKey` binds a reservation to `did` when given. `@open-federation/pseudonym` adds `openAccountForMove` and `signOwnerJwt`. Migration `scripts/migrate-042-account-migration.sql` (`users.migrating_in`, `reserved_signing_keys.did`). E2E tests can start a second PDS (`tests/e2e/second-pds.ts`).
- **Account migration, repository import** (#262): `com.atproto.repo.importRepo` lets an account that is moving here load its own repository. The CAR is fully verified first (DID, commit signature against the DID's current atproto key, complete record tree) and stored in one transaction with batched inserts, replacing the placeholder repo.
- **Account migration, activation** (#263): `com.atproto.identity.getRecommendedDidCredentials`; `com.atproto.server.activateAccount` (revision 2) activates an account that moved here once its DID points here (`IncompatibleDidDoc` otherwise). `@open-federation/pseudonym` adds `moveAccount` (the whole move in the standard order, refusing to change the DID until the new PDS holds the exported repository) and `buildMoveOp({ handle })`. The stage demo moves Night Desk this way and then publishes from the new home; the admin import route is gone.
- **Account migration, blobs** (#264): `com.atproto.sync.listBlobs` (the blobs a repo's records reference) and `com.atproto.repo.listMissingBlobs` (the ones this PDS does not hold yet); `uploadBlob` works for an account that is moving here before activation; `checkAccountStatus` reports `expectedBlobs` / `importedBlobs`. `moveAccount` copies missing blobs (`copyMissingBlobs`) and will not change the DID until all of them arrived. In the stage demo Night Desk gets a profile picture when it first publishes, and it moves with the account.
- **Account migration, the gate and safety rules** (#265): `MIGRATION_ACCOUNTS` (`open`/`invite`/`closed`) and `MIGRATION_PSEUDONYMS` (`open`/`token`/`closed`, never invite codes) decide whether accounts may move here; refusal happens at `createAccount` before anything changes; the policy is in `getPublicConfig`. `createAccount` (revision 2) takes a blind `token` in `token` mode. A deactivated account keeps a limited session (`createSession`, pseudonym `createSession` revision 2, `refreshSession` return `active: false, status: 'deactivated'`; other endpoints answer `AccountDeactivated`), so nobody is locked out; `activateAccount` switches an account on only where its DID points, so a copy left behind by a move is reactivated by pointing the DID back, and `moveAccount` moves back into such a copy. Automatic clean-up (`MIGRATION_CLEANUP_DAYS`) removes only copies that never activated here and whose DID named another PDS on two sweeps in a row, keeping a flag rather than a timestamp. Migration `scripts/migrate-043-migration-cleanup.sql`.
- **Account migration, user accounts** (#266): a user account moves with the old PDS's help, in the standard AT Protocol shape. New PDS: `createAccount` (revision 3) accepts service auth from the old PDS plus `email`, `password` and `inviteCode`, makes a custodial rotation key for the account (2-of-3 shares, share 1 returned as `rotationDeviceShare`), and `getRecommendedDidCredentials` (revision 2) recommends it. Old PDS: `com.atproto.identity.requestPlcOperationSignature` emails a one-time code, `signPlcOperation` signs the update with the rotation key it holds after the code and the password, `submitPlcOperation` posts it. Two-PDS E2E (`tests/e2e/custodial-migration.e2e.test.ts`) with the client flow in `tests/e2e/custodial-move.ts`. Migration `scripts/migrate-044-custodial-migration.sql`.
- **Community migration** (#267, ADR-002): a community moves with the owner's primary rotation key. New PDS: `net.openfederation.community.migrateIn` (proof JWT; pulls the repository and blobs from the DID's current home, rebuilds member and attestation indexes, fresh signing and recovery keys), `checkMigration`, `activate` (once the DID points here; fetches the attestation keys). Old PDS: `getMovedKeys` hands the private attestations' keys over sealed to the DID's new signing key (ECIES), and marks the copy `moved`; `markMoved`. Ownership is by DID (`communities.owner_did`), so the owner may live on any PDS. Gate `MIGRATION_COMMUNITIES`. Migration `scripts/migrate-045-community-migration.sql`.

### Fixed

- A deactivated account could not sign in again once its access token expired (`createSession` and `refreshSession` refused it, and `activateAccount` needs a session), so self-deactivation was a lockout until an admin stepped in. Deactivated accounts now get a limited session (#265).

- `net.openfederation.admin.importRepo` (revision 4) now verifies the backup before storing it (new errors `UnresolvableDid`, `InvalidSignature`, `InvalidRepo`), writes it in one transaction instead of leaving a half-imported repo on failure, keeps only the blocks of the verified repo, and stores records in AT Protocol JSON form (blob references as `{ $type: 'blob', ref: { $link } }`) (#262).
- `net.openfederation.community.transfer` no longer returns 500 on success: the package carried an undeclared `$type` field, which output validation refused. The web dashboard now asks for the password (#260).

### Removed

- `net.openfederation.community.transfer` and the dashboard's Transfer action: a community moves with `community.migrateIn` and friends (#267).

### Changed

- Community ownership is decided by DID (`communities.owner_did`, backfilled from `created_by`) everywhere: guards, `community.get`/`update`/`delete`/`export`, attestation disclosure and its audit log (#267).
- `communities.status` gains `importing` and `moved`; writes to such a community answer `CommunityImporting` / `CommunityMoved` (declared on every write lexicon that goes through the community guards, revisions bumped).

- `com.atproto.server.activateAccount` and `deactivateAccount` record no status timestamps for pseudonyms.
- New error `NoEmail` on `com.atproto.server.confirmEmail`, `requestEmailConfirmation` and `net.openfederation.admin.createVerificationChallenge` (accounts without an email).
- `net.openfederation.account.list` (revision 2): `email` is optional and omitted for accounts without one (pseudonyms); previously such an account made the endpoint return 500.
- New error `ProbationLimit` (429) on `com.atproto.repo.createRecord`, `putRecord`, `uploadBlob`, `net.openfederation.forum.createThread`, `forum.createPost` and `calendar.createEvent` for pseudonyms in their probation period.
- `auditLog()` drops entries whose actor or target is a pseudonym; disclosure audit stores no IP for pseudonym requesters.
- `net.openfederation.community.transfer` (revision 2) declares the `password` it has always required, plus the `Unauthorized` error for a wrong one. Before, the runtime refused the field and no request could succeed (#260).
- Requirements note: `@cloudflare/blindrsa-ts` (used by the pseudonym package) declares `engines.node >= 24`, while this repo's root declares `>=22 <25`.

## [0.4.0] - 2026-08-07

Everything below shipped since the 1.2.0 heading. **Versioning note:** the
1.x line carries no semver stability guarantee — this project is
pre-production, and 2.0 is reserved for the first release validated against
a real downstream use case. Breaking changes in 1.x are called out inline
(this release: Tier 1 wallet signing now requires a browser `Origin`, so
server-to-server callers of `wallet.sign`/`signTransaction`/`grantConsent`
are cut off; production deployments must configure SMTP or set
`ALLOW_NO_EMAIL=true` to boot).

### ATProto blob compliance: getBlob and profile avatars (#82)

The blob layer already existed — `com.atproto.repo.uploadBlob`, local/S3
stores, ownership tracking. What #82 still needed was the standard way to
read the bytes back and a way to put an uploaded blob on a profile.

- **`com.atproto.sync.getBlob`**: raw bytes by (did, cid), with the binding
  enforced — a blob is fetched from the repo that references it, never from a
  global content store keyed by hash alone. Unauthenticated like upstream,
  which is compatible with ADR-001: the CID is the capability, published only
  inside records, and records are where the membership gate lives. Gating the
  bytes would break every browser `<img>` tag instead.
- **`updateProfile` accepts `avatar` and `banner`** as the exact blob object
  `uploadBlob` returned, validated against `blob_owners` so a profile can
  only reference blobs its own DID uploaded (`InvalidBlobRef` otherwise, now
  declared); `null` removes the image. `avatarUrl` strings keep working.
- Lexicons: `com.atproto.sync.getBlob` new; `account.updateProfile` 1→2.

### Security: private communities are PDS-local, decided and enforced (#85)

ADR-001 records the decision issue #85 asked for: private communities do not
federate (option 1), with a trusted-peer allowlist (option 2) named as the
upgrade path and encrypted repos (option 3) deferred to its own ADR if ever
needed. Discovery is existence-visible, content-stripped — a `did:plc`
community's existence and handle are in the public PLC directory by design,
so hiding them here would be theater; everything past existence is protected.

The audit behind the ADR found the posture already implemented on every repo
and read surface, and **two live leaks on the ActivityPub side**, both closed:

- **`/ap/actor/:did` served a private community's display name, description
  and linked application instances to anyone holding the DID** — which PLC
  hands out. The actor still exists (the owner deliberately linked AP
  instances that need it for addressing and signature verification) but is
  now stripped: identity and public key only.
- **`/.well-known/webfinger` advertised a private community's profile page.**
  It still resolves the handle — existence is public regardless — but carries
  no content links.

Both leaks survived because the AP router was mounted inside `main()`, which
never runs under the test harness — the routes were untestable, so nothing
could pin them. The router is now always mounted and gates itself on
`ACTIVITYPUB_ENABLED` per request, like the chain module, so tests exercise
what production runs.

- `src/federation/privacy.ts` is the single predicate, and ADR-001 carries
  the standing rule: **any future firehose, `subscribeRepos`, `listRepos` or
  relay surface MUST exclude private DIDs**. That sentence is the issue's
  actual payload — the moment a relay surface ships without it, "private"
  silently regresses to "public".
- `tests/api/federation-privacy.test.ts` walks one real private community
  across every row of the ADR's enforcement map: sync/repo endpoints,
  listAll, listMembers, the stripped actor, webfinger — plus the inverse
  (a public community keeps everything) and the member view.

### Email verification on registration (#83)

Registration now issues a 24-hour, single-use verification token and emails a
link; redeeming it sets `users.email_verified_at`. Token mechanics mirror
`password_reset_tokens` — hashed at rest, burned on any redemption attempt —
and the token records the address it was issued for, so an email change
between issue and confirm invalidates the link rather than verifying an
address the user no longer claims.

- **ATProto-compatible endpoints**: `com.atproto.server.confirmEmail` and
  `com.atproto.server.requestEmailConfirmation` (resend; rate-limited;
  idempotent once verified; surfaces delivery failure — the caller is asking
  precisely because the last email did not arrive). `confirmEmail`
  deliberately works without a session, diverging from upstream: the token is
  the proof of mailbox ownership, and under `require-for-login` an unverified
  user cannot create the session upstream assumes. A presented session must
  belong to the account being verified.
- **A human-readable landing page** at `/verify-email` — the emailed link
  works in a browser, logged out, with no web-UI dependency.
- **Enforcement is the operator's decision** (`EMAIL_VERIFICATION_POLICY`):
  `off`, `advisory` (default — surfaced in `getSession.emailConfirmed`,
  gates nothing), `require-for-write` (acting endpoints refuse with
  `EmailNotVerified`, enforced in `requireApprovedUser`), or
  `require-for-login` (`createSession` refuses unverified local accounts).
  An unrecognized value warns and falls back to advisory: a typo must
  neither lock users out nor silently disable verification.
- **The gating policies cannot deadlock or lock out the operator**: the
  confirm path needs no session, and the bootstrap admin is marked verified
  at startup — the operator configured that address themselves, which is the
  attestation verification exists to obtain.
- Verified state is read fresh from the database when a gating policy needs
  it (and surfaced fresh in `getSession`), never from a JWT claim — a claim
  would keep reading "unverified" after the user verifies mid-session. Under
  `off`/`advisory` the lookup does not run at all.
- `EmailNotVerified` joins the standard XRPC error set alongside
  `AccountSuspended`/`AccountNotApproved` — the account-state family that can
  surface on any authenticated endpoint. Lexicons: `createSession` 1→2
  (declares `EmailNotVerified`), `getSession` 1→2 (`emailConfirmed` in
  output), plus the two new endpoint schemas.

### Email: delivery tells the truth (#83, part A)

Groundwork for email verification, and a fix for a live hazard: `sendEmail`
could not fail. With no SMTP configured it logged to the console and returned;
a rejected send was caught and swallowed. Password reset reported success
while delivering nothing — and since no SMTP has ever been configured on this
deployment, no email has ever actually been sent, and nothing said so.

- **`sendEmail` returns a discriminated outcome** (`sent`, `not-configured`,
  `suppressed`, `failed-transient`, `failed-permanent`) and still never
  throws. Callers judge for themselves: an unsendable password-changed
  *notification* is a log line; an unsendable admin verification challenge is
  now a 502 telling the admin the code never went out. The
  enumeration-resistant endpoints (`requestPasswordReset`, `initiateRecovery`)
  deliberately do NOT surface delivery failure to the caller — "delivery
  failed" implies the account exists — it goes to the audit log and the
  deliveries table instead.
- **Every send lands in `email_deliveries`** (recipient, purpose, outcome,
  error, provider message id) — the operator's ground truth for "did my mail
  go out". Bodies are never stored: reset/recovery emails carry live secret
  URLs, the same tokens the database deliberately holds only as hashes.
  For that reason retry is bounded and in-process (SMTP 4xx and connection
  errors, two backoff attempts), not a durable outbox.
- **The transport is verified at boot.** Production without SMTP refuses to
  start — matching `AUTH_JWT_SECRET` — unless `ALLOW_NO_EMAIL=true` states
  the choice. A configured-but-unreachable transport logs loudly and shows in
  `/health` (`email: ok | unreachable | not-configured`) but does not kill
  the server: the mail host being down must not take the PDS with it.
- **Bounce and complaint webhooks** (`/webhooks/email/{postmark,resend,ses}`,
  enabled by `EMAIL_WEBHOOK_TOKEN`, routes absent otherwise). Hard bounces and
  complaints suppress the address — `sendEmail` refuses it before contacting
  the server — soft bounces are recorded but never suppress. SES/SNS
  subscription handshakes are logged for manual confirmation rather than
  auto-fetched (fetching a URL from an inbound body is SSRF).
- `docs/EMAIL.md`: operator guide for all three supported paths —
  transactional provider, Google Workspace, self-hosted MTA — with the
  operational costs of each stated rather than implied.
- `admin.createVerificationChallenge` lexicon revision 1→2 for the declared
  `EmailDeliveryFailed` error.

### Testing: the suite stops failing at random, and runs twice as fast

The full suite failed one or more unrelated tests per run — a different test
each time, every one passing in isolation (issue #222). Two independent causes,
found by instrumenting supertest rather than by reading code.

**Requests were sometimes answered by other software on the machine.**
`request(app)` makes supertest call `app.listen(0)` for *every request*, so a
full run cycled through thousands of OS-assigned ephemeral ports — the same
49152–65535 range every other local daemon uses. A captured failure shows an
XRPC request answered by `server: CCLibrary/4.18.2` (Adobe Creative Cloud) with
`405 MethodNotAllowed`; others arrived as `ECONNRESET` or `socket hang up` from
ports with nothing listening. That explains every property of the bug: a
different test each run, because the failure belonged to whichever request drew
a contended port; passing in isolation, because one file draws far fewer ports;
and a `405` no code in this repository can emit, because none did.

The helpers now hand supertest one already-listening server, so the churn — and
the collision window — stops existing.

**`beforeAll` hooks could exceed their 30s budget under load.** `bcryptjs` is a
pure-JS implementation, costing ~284ms to hash and ~276ms to verify at 12
rounds, all of it on the event loop. Every `createTestUser` does a register plus
a login, so a file creating four accounts spent ~2.2s in bcrypt before touching
PLC or the repo. Failures tracked wall-clock exactly: runs at ~300s passed,
runs at 575s and 919s timed out.

The work factor is now test-only configurable and defaults to 4 under
`NODE_ENV=test`. **The floor is enforced in code, not in configuration**:
outside `NODE_ENV=test` it is 12 whatever the environment says, so a stray
`TEST_BCRYPT_ROUNDS` in a deployment cannot weaken password hashing. Hashes
already written at 12 rounds keep verifying.

- **Verification: 6 consecutive clean full-suite runs**, against 3-of-5 with the
  port fix alone and roughly half before either. Suite wall-clock fell from
  ~310s to ~145s.
- A guard test pins the property the bug violated — every response carries a
  header only this application sets, and a burst of requests uses one address.
  Reverting the helper change fails it immediately (60 ports instead of 1).
  It checks *who answered*, not *what status came back*, because a foreign
  daemon returning a plausible 200 would corrupt a test silently — the case a
  retry-on-error workaround could never have covered.

### Testing: the global rate limit is configurable

Found while investigating #222, which it does **not** close: the suite still
fails intermittently without it, so this is a real bug that was masking nothing.

`globalLimiter` applies to every request at 120/minute per IP and its ceiling was
written in code. It was therefore the one limiter `tests/api/setup.ts` could not
raise, though that file raises the other four for precisely this reason and says
so. Every test file drives the same long-lived app from `127.0.0.1`, so the suite
exhausts 120 requests inside its first minute; whichever test is running when the
budget runs out gets a 429. A single file stays under the cap, which is why every
failure looked spurious when re-run alone.

- `GLOBAL_RATE_LIMIT` now sets it, defaulting to the same 120 — **no change to
  production behaviour**. It is also a knob operators wanted anyway: a
  deployment whose clients share an egress IP (a corporate NAT, a mobile
  carrier, a proxy that does not forward the real address) was rate-limiting
  them collectively with no way to say otherwise.
- Documented in `.env.example` and the `CLAUDE.md` environment table.
- A regression test pins both halves: the ceiling comes from the environment,
  and a burst above the production default draws no 429. Hard-coding `max: 120`
  again fails it immediately.

### Security: time-limited disclosure grants expire when they say they do

Fifteen columns were `timestamp WITHOUT time zone`, and the two things written
into them disagreed about which clock they meant. Postgres defaults and
comparisons (`CURRENT_TIMESTAMP`, `NOW()`) produce local wall-clock time; the
application passes a JS `Date`, which the driver serialises as UTC. Where the
application wrote and Postgres compared, a credential's real lifetime became
`TTL − UTC offset` (issue #221).

One column was actually affected: **`viewing_grants.expires_at`**, written from
a JS `Date` and compared against `NOW()` in four places. West of UTC a
time-limited attestation disclosure grant stayed redeemable for the offset —
4–5 hours at US timezones — past the expiry it was issued with, which defeats
the point of the feature. East of UTC it was born expired, which is why the
disclosure suites failed on a developer machine and passed in CI.

Railway runs UTC, where the offset is zero, so no deployed grant was ever
mis-scoped. This is a latent bug being closed, not an incident.

- All 15 naive columns are now `TIMESTAMPTZ` (`migrate-038`), removing the class
  rather than the instance: no future writer has to know which of the two
  conventions a column is on, which is what allowed this.
- The migration states the source zone **per column**. A plain
  `ALTER ... TYPE timestamptz` reads existing naive values as the *server's*
  zone — correct for the columns Postgres wrote, and wrong by the offset for the
  ones the application wrote, which would silently shift every stored instant.
  The application-written columns use `USING … AT TIME ZONE 'UTC'` explicitly.
  Verified against pre-existing data: a grant reading −120 minutes of remaining
  life before the migration reads +60 after it.
- `disclosure_sessions.expires_at` had the same mismatch but nothing compared it
  against `NOW()`, so it was latent rather than live. Converted with the rest.
- The convention is now recorded at the top of `schema.sql`.
- **Not affected, contrary to the issue as first written**: `sessions`,
  `password_reset_tokens`, `recovery_attempts`, `wallet_dapp_consents`,
  `invites` and `oauth_requests` were already `TIMESTAMPTZ`. Nor were the naive
  columns Postgres both wrote and compared (`wallet_link_challenges.expires_at`,
  and every `DEFAULT CURRENT_TIMESTAMP` column) — both sides were on the same
  clock. The correction is recorded on the issue.

### Governance: resolution is crash-atomic

Resolving a proposal wrote three separate signed commits — the decision record,
the proposal's terminal state, then the change the proposal authorized. A crash
between the second and the third left a durable `approved` proposal whose change
had never happened, and nothing would ever revisit it, because the proposal was
no longer `pending-application`. #205 made that window observable (the failure is
audited) and reachable from a read (lazy application runs on `getProposal`), but
not impossible (issue #188).

The three writes are now **one** signed commit. `PgBlockstore.applyCommit`
already wrote its blocks and its new root inside a single Postgres transaction,
so batching through `Repo.applyWrites` makes the whole resolution atomic without
an outbox, a durable intermediate status, or a retry path: either the repo holds
the decision, the closed proposal and the change, or it holds none of them.

It is also the more faithful reading of the protocol — a decision and the change
it authorizes are one act, and a repo revision is what ATProto has to say "these
happened together".

- `RepoEngine.applyWrites(keypair, ops)` writes and deletes several records in
  one commit. `deleteRecord` now shares its cache cleanup, so a delete means the
  same thing whichever way it was issued.
- `ensureDecisionRecord` becomes `prepareDecisionRecord`, returning the decision
  reference plus a write op for the caller to batch instead of committing. Reuse
  of an existing decision — an override round's supersession (#199), or a
  pre-#188 crash — is unchanged, and is now expressed as the absence of an op.
- `proposalWriteOp` and `proposedChangeOps` expose the proposal write and the
  authorized change as ops. Both the immediate path (`voteOnProposal`) and the
  lazy timelock path (`applyIfDue`) commit once.
- **An ordering rule disappears rather than being managed.** The decision was
  written first specifically so a proposal could never be closed citing a
  decision that did not exist; one commit makes that impossible by construction.
- **Applicability is settled before the commit on every path.** A settings
  proposal that would leave the community ungoverned is refused while the
  proposal record is still being built, so a refused change can never leave a
  record asserting an `appliedAt` that did not happen. Previously only the
  timelock and override paths did this.
- **A delete of a record that is already gone is dropped rather than issued.**
  Idempotence is what makes a retry after a crash safe, and `applyWrites` would
  reject a delete of a missing rkey — failing on exactly the path that exists to
  recover.
- Fault-injection tests inject at the blockstore transaction, where a real
  process death would land, and sweep how many commits survive: the invariant
  (a proposal is open/pending, or closed with its change applied — never closed
  without it) is asserted at each. Failing *every* commit would have proved
  nothing, since the old code's first commit would have failed too.

### Governance: an objection no longer ends the matter

PRD #189 specified "objection → application held pending **re-review per
community rules**". The hold shipped; the re-review did not. `objected` was
terminal — `applyDueProposals` only looked at `pending-application`,
`objectToProposal` refused an already-held proposal, and `voteOnProposal`
required `status === 'open'` — so at the default threshold of 1, any single
member holding `community.governance.write` could permanently veto any decision
of a majority-governed community. That is not a contest window, it is unanimity
(issue #199).

A hold now opens **one** override round (`objection-override`): the same
electorate votes again against a higher bar, inside a time-boxed window.
Reaching it applies the change; the round expiring short of it rejects the
proposal, so the objection stands. An objection therefore raises the bar a
decision must clear rather than replacing the decision.

The asymmetry with the `did:plc` rotation-recovery idiom this mechanism mirrors
is what forces the round to exist: there the contester is the account owner
recovering their own identity, and permanence is right because nobody else has a
claim; here the contester is one of N peers overriding N−1.

- **`overrideQuorum` is votes *for*, and only votes for.** The round asks whether
  a stronger mandate exists than the one that was objected to; abstention and
  opposition answer that the same way. Absent an explicit
  `governanceConfig.objectionOverrideQuorum` it is two-thirds of the electorate,
  floored at `quorum + 1` and **capped at the electorate itself** — without the
  cap, a community whose quorum already equals its membership would face a bar no
  vote could clear, reinstating the permanent veto in exactly the small
  communities most exposed to it.
- **The bar and the electorate are frozen onto the proposal when the round
  opens**, never recomputed. A bar that moved with the membership could be
  cleared by adding or removing members mid-round rather than by winning the
  argument.
- **The round starts from zero votes.** The vote cache is cleared and
  `overrideOpenedAt` becomes the tally epoch (`tallyEpoch`), because counting the
  first round's votes towards the higher bar would clear it with the very mandate
  that was objected to.
- **A carried override applies immediately** — no second contest window. The
  change already served one, and that window is what produced the objection;
  objecting again is refused, so another window would be a delay nobody could
  use.
- **Expiry rejects.** A round nobody answered is a mandate nobody has. Closing is
  lazy, exactly as application is, so the window is a floor on the delay rather
  than a promise of an instant.
- **Opt out, not opt in.** `governanceConfig.objectionReview: 'none'` restores
  the terminal `objected` state for a community that deliberately wants a hold to
  be final. Anything unrecognized is the default: a typo must not silently hand
  one member a veto, so `objectionReview` is validated and an unknown value is
  rejected outright.
- New config: `objectionReview`, `objectionOverrideQuorum`,
  `objectionOverrideDays` (default 7). Lexicon revisions:
  `setGovernanceModel` 5→6, `getProposal` 5→6, `listProposals` 3→4,
  `objectToProposal` 1→2, `voteOnProposal` 6→7 — the last four had descriptions
  asserting the permanence that is no longer true.
- The offline verifier gains `override-round` and `override-round-due`, both
  pending rather than faults, and corroborates a round's objections exactly as it
  corroborates a terminal hold.

### Governance: the application half of the evidence chain is verifiable offline

`verifyDecision` answers whether a decision was soundly *reached*, and
deliberately ignores objections — an objection contests the application, not the
votes cited, and treating one as a defect would make a sound decision verify as
unsound because someone disagreed. That left the other half unanswerable
offline: a decision can be perfectly sound and still have been applied a day
early, or applied over a hold that should have stopped it (issue #201).

`verifyApplication` is the sibling that answers it, under the same constraints —
no database, no network, no clock — reusing `checkObjectionRecord` and
`objectionThreshold` from `decision-rules.ts` so the online and offline rules
cannot drift. Exposed as `ofc governance verify-application`.

- **Application is lazy, and the verdict respects that.** There is no scheduler:
  a proposal whose window has elapsed is applied by the next interaction that
  touches it, so the timelock is a floor on the delay rather than a promise of
  an instant. An unapplied proposal past its `applyAt` is `application-due` — a
  state, not a defect. Only the inverse is provable dishonesty:
  `early-application`, a change applied before the window it published closed.
- **Distinct codes rather than a boolean**: `applied`, `held`,
  `nothing-to-apply`, `window-open`, `application-due`, `pending-application`,
  `closed-unapplied`, `early-application`, `applied-over-objection`,
  `unevidenced-hold`, plus the structural `malformed-proposal` /
  `missing-evidence` / `forged-signature` / `tampered-evidence`. Only
  illegitimate verdicts exit 1.
- **Time enters only where it must.** `--as-of` is optional; every clock-free
  verdict renders without it, and only the open/due distinction is left
  unevaluated rather than resolved against an invented now. A verdict that
  silently depended on when it was run would not be reproducible.
- **`closed-unapplied` is its own verdict** because the signed record genuinely
  does not separate a passed change refused as unapplicable — which the PDS
  records exactly this way — from an application silently skipped.
- **What it cannot decide, it says.** An objection record carries no membership
  evidence (unlike a vote record since #200), so objector entitlement rests on
  the community's word: `objector-eligibility-unverified` travels with every
  verdict that counts one. Symmetrically, a hold whose objector's repo was not
  supplied is the `hold-unverified` note, never an accusation; it becomes
  `unevidenced-hold` only when that repo *is* supplied, verifies, and contains
  no countable objection.
- `loadRepo` / `locateRecord` are now exported from `verify-decision.ts` and
  shared, so both verifiers mean the same thing by "in the signed repo".
- Corrects a stale claim in `cli/README.md` that voter eligibility is unchecked;
  #200 made it checked, as of the moment each vote was cast.

### Governance: decision records are reproducible

`votes` on a decision record was emitted in Map insertion order, which followed
an unordered SQL scan. Nothing downstream noticed — the offline verifier compares
CID sets and the tests normalised the sequence away — but it meant two PDSes
replaying the same history produced records with different CIDs, and every
decision comparison had to be lossy (issue #204).

The tally now sorts by `voteOrderKey`: the same earliest-`createdAt`,
rkey-as-tiebreak ordering the one-vote-per-voter rule already applies, so no new
notion of order is introduced. `for` and `against` remain grouped, each side
chronological. The underlying query is ordered too, so the intermediate state is
reproducible as well.

No lexicon change — the record's shape is unchanged, only the sequence within an
existing array. Decisions written before this keep whatever order they were
written with; nothing rewrites them.

### Governance: residuals from the verifiable-decisions branch

Three small items carried past #189, grouped (issue #202).

- **`governanceConfig` merges a level deeper.** Replacing it whole meant a
  proposal to change only `quorum` also reset `timelockHours` to 24 and
  `objectionThreshold` to 1 — governance changes nobody voted for, arriving as a
  side effect of the one that was. A decision now changes exactly what it
  proposed. Merge semantics follow JSON Merge Patch (RFC 7386): omitting a key
  leaves it alone, and `null` removes it — removal has to stay expressible,
  since dropping `anchoring` is how a community stops anchoring.
- **A standing objection is visible before it holds.** Below
  `objectionThreshold` the proposal's `objections` cache is deliberately not
  written, so an objection that had been raised but not yet taken effect existed
  only in the audit log and the objector's repo. `getProposal` now reports
  `objectionCount` and `objectionThreshold` while any objection stands, counted
  from the objectors' signed records rather than the cache.
  `net.openfederation.community.getProposal` revision 4→5.
- **Three lexicon descriptions corrected.** `governance.decision`,
  `governance.vote` and `governance.objection` each claimed records could be
  verified "without trusting the community's PDS". They now state the real
  property — tamper-evidence and public consistency, with independence complete
  only for externally-hosted accounts — matching what the verifier docstring and
  `cli/README.md` already say. Revisions 1→2, 2→3 and 1→2 respectively.

### Security: external-login handoff codes are bound to the initiating browser

The 60-second code that hands an external ATProto login back to the dashboard was
a bare bearer value: whoever held it could redeem it. An attacker could complete
OAuth as themselves, withhold the code, and send `/callback?code=...` to a
victim, whose browser would silently become signed in as the attacker — login
CSRF / session swapping (issue #146).

- The dashboard now generates a random verifier per login attempt, keeps it in
  `sessionStorage` (tab-scoped, so a code opened in another tab cannot borrow
  it), and sends only its SHA-256 as `codeChallenge` on
  `net.openfederation.account.resolveExternal`. The challenge rides in the OAuth
  `state` the ATProto client persists, so it survives the round-trip through the
  external PDS without a cookie — which matters because SDK consumers are
  cross-site and a `SameSite=None` cookie would have been required otherwise.
- `/oauth/external/complete` requires the matching `codeVerifier` for any
  web-flow code, compared in constant time. Codes are burned on **any**
  redemption attempt, so a failed try cannot be retried.
- Fails closed on downgrade: a web-flow code that carries no challenge is
  rejected rather than treated as unbound. Without this, an attacker could force
  the SDK branch (the dashboard origin is an allowed redirect target) and obtain
  a code the dashboard would still redeem.
- The dashboard also refuses to present a code when the tab holds no verifier,
  so an unbound code is never even sent.
- Refusals are audited as `auth.external.handoffRejected`.
- **SDK consumers are unaffected.** The redirect flow keeps working without a
  verifier, since consumers supply and validate their own `state` on their own
  callback. `net.openfederation.account.resolveExternal` revision 1→2 for the new
  optional `codeChallenge` input.

### Governance: voter eligibility is evidence, not an assumption

Nothing checked that a counted vote came from someone entitled to cast it.
Neither the online tally nor the offline verifier looked at membership, so a
decision citing five authentic, well-formed votes from five DIDs that were never
members verified as `valid` — the largest remaining gap in the evidence chain
(issue #200).

A vote record now carries the community-signed member and role records consulted
when it was cast, plus the permission they resolved to, and the offline verifier
rechecks them against the community's own repo.

- **Judged as cast, not at resolution.** A signed act is not unmade by a later
  removal, and tying eligibility to resolution-time membership would let an owner
  flip a result by removing voters mid-vote. No live outcome changes.
- Evidence that *disproves* entitlement — a cited role record without
  `community.governance.write`, a member record naming a different role, a
  citation pointing at another community — is `ineligible-vote`.
- Evidence that can no longer be resolved is the new `membership-unverified`
  note, never a pass and never an accusation: repo exports prune superseded
  blocks, so an honest decision becomes uncheckable with time. Votes written
  before this existed carry no evidence and verify with the note.
- Permission resolution mirrors `getCallerCommunityCapabilities` exactly,
  including the `roleRkey` indirection — a member record can name role "member"
  while being assigned moderator, and resolving by name would have read the wrong
  permission set. `LEGACY_ROLE_PERMISSIONS` moved into `decision-rules.ts` so the
  live check and the verifier share one table; tests assert the shared constants
  equal the auth layer's.
- `net.openfederation.governance.vote` revision 1→2 for the new `eligibility`
  block.

### Security: Tier 1 wallet consent is bound to the browser Origin

**Breaking for server-side callers of Tier 1 signing.** A `wallet_dapp_consents`
row authorizes one dApp origin, but that origin arrived only as a caller-declared
body field or `X-dApp-Origin` header. Anyone holding a user bearer token could
therefore declare another application's origin and sign under the consent that
application received — and, because `grantConsent` took its origin the same way,
could equally mint a consent for any origin and sign under it without one
existing first. Guarding only the signing endpoints would have moved the attack
one step earlier rather than stopping it, so all three are bound (issue #101).

- `wallet.grantConsent`, `wallet.sign` and `wallet.signTransaction` now require
  the browser's `Origin` header to match the declared `dappOrigin`. Mismatch is
  `OriginMismatch` (403); an absent or opaque `null` Origin is `OriginRequired`
  (403).
- **Browsers are unaffected** — the SDK already sends `dappOrigin` as
  `location.origin`, which is what the browser puts in `Origin`.
- **Server-to-server callers can no longer use Tier 1 signing.** Accepting a
  missing `Origin` would let any non-browser client opt out of the guard
  entirely. Backends that need to sign should hold their own keys with a Tier 2
  or Tier 3 wallet.
- Refusals are audited as `wallet.sign.originRejected`,
  `wallet.signTransaction.originRejected` and `wallet.consent.originRejected`,
  recording both the declared and the actual origin.
- Lexicon revisions: `wallet.sign` 2→3, `wallet.signTransaction` 1→2,
  `wallet.grantConsent` 1→2.

### Governance: verifiable decisions, a contest window, and no chain authority

Community governance is now decided from voter-signed records and published as
evidence a third party can recheck offline. The chain, where a community uses
one, is a notary that witnesses a decision — never an authority that makes one.
No outcome anywhere depends on a chain read.

#### Added
- **`net.openfederation.governance.vote`** (new lexicon): every counted vote is a
  record in the *voter's own* repo, signed with the voter's key. The proposal's
  `votesFor`/`votesAgainst` arrays are now a non-authoritative read cache.
- **`net.openfederation.governance.decision`** (new lexicon): written to the
  community repo when a proposal resolves, citing the proposal CID, the CID of
  every counted vote record, the quorum rule applied, the outcome, and any
  disclosed gap (`uncountedVotes` / `evidenceComplete`).
- **`net.openfederation.governance.objection`** (new lexicon): an objector-signed
  record in the objector's own repo contesting the *application* of a decision.
- **`net.openfederation.community.objectToProposal`** (new endpoint): raise such
  an objection inside a proposal's timelock window. Eligibility is the same
  `community.governance.write` permission that gates voting.
- **`ofc governance verify-decision`** (new CLI command): verifies a decision
  offline from CAR exports and DID documents — no server, no database, no
  network DID resolution. Exit status is the verdict in both output modes.
  `src/governance/decision-rules.ts` is the single rule implementation shared by
  online resolution and this verifier, so the two cannot drift.
- `governanceConfig.timelockHours` and `governanceConfig.objectionThreshold`
  settings.

#### Changed — behaviour changes for existing communities

1. **`setGovernanceModel` now enforces governance.** Changing the governance
   model is a write to the protected settings record, so under `simple-majority`
   or `on-chain` it requires a proposal and a quorum. An owner with
   `community.settings.write` can no longer change the model directly; the
   endpoint answers `403 GovernanceDenied` with `requiresProposal: true`. The
   old `on-chain` downgrade ratchet and its "PDS admin override" are gone —
   a community leaves a model by the same route it decides anything else.
2. **A passed proposal no longer applies immediately.** It resolves into
   `pending-application` and waits `governanceConfig.timelockHours`, which
   defaults to **24 hours** when the settings record does not state it. To keep
   the previous behaviour a community must set `timelockHours: 0` explicitly —
   and, under a voting model, must do so through a proposal. During the window
   any member who could have voted may object; once
   `governanceConfig.objectionThreshold` (**default 1**) countable objections
   exist the change is held. **A hold is permanent**: there is no expiry, no
   re-review, and no automatic re-vote, so at the default threshold a single
   eligible member can veto a passed proposal indefinitely. Raise
   `objectionThreshold` if that is not what the community wants.
3. **A voter with no repository can no longer vote.** `voteOnProposal` answers
   `400 VoteNotRecordable` for accounts that cannot sign a vote record
   (external accounts, the bootstrap admin). Counting them would put a
   permanently unevidenced name in the tally and deadlock resolution, which
   requires the records and the cache to agree.

Proposals created before this change carry no `evidenceModel` marker and
continue to resolve under the old array arithmetic; nothing is rewritten
retroactively.

#### Upgrade note
`ensureSchema()` only runs `schema.sql` when the `users` table is absent, so the
indexes added for this work do **not** apply to an existing database. Run
`scripts/migrate-035-governance-vote-record-index.sql`,
`scripts/migrate-036-governance-objection-index.sql`, and
`scripts/migrate-037-governance-anchor-audit-index.sql` by hand on upgrade — see
`DEPLOYMENT.md`.

#### Known limits
Verification establishes tamper-evidence and public consistency, not
independence from a PDS that holds its users' signing keys; and voter
*eligibility* (that a counted DID was a member with `community.governance.write`
at the time) is not checked online or offline. Both are stated in
`src/governance/verify-decision.ts` and `cli/README.md`.

## [0.3.0] - 2026-06-25

### Added
- **Community Forum** (`net.openfederation.forum.*`): native threaded discussions as ATProto records — threads and posts stored in author repos, aggregated into `forum_threads`/`forum_posts` index tables; moderation via hide/delete; 8 XRPC endpoints
- **Community Events & RSVPs** (`community.lexicon.calendar.*`): calendar events stored in community repos, RSVPs stored in attendee repos with `subject.uri` linking; RSVP counts aggregated in `event_rsvps` index table; 3 XRPC endpoints
- **Forum index backfill** (`scripts/backfill-forum-index.ts`): `backfillForumIndex()` reconstructs all index tables from `records_index` without touching the underlying repos — runnable standalone via `npx tsx scripts/backfill-forum-index.ts`
- No ActivityPub content federation — identity layer only; forum and calendar content stays on-PDS

## [0.2.0] - 2026-04-29

### Added
- **Contact graph** (`net.openfederation.contact.*`): bidirectional contact relationships with explicit consent — sendRequest, respondToRequest (accept/reject), removeContact, list, listIncomingRequests, listOutgoingRequests (closes #67)
- **Write-time member display projection** (#66): `members_unique` now stores denormalized display/role/kind columns; new `community_attestation_index` table; `listMembers` and `listAttestations` include resolved `displayName`/`avatarUrl` fields without N+1 fetches
- **XRPC output shape smoke tests** (#65): CI-time validation that handler responses match their lexicon schemas; catches handler/schema drift before production

### Fixed
- `account.list` was returning raw pg-node `Date` objects for `createdAt`/`approvedAt` instead of ISO strings (#65)
- XRPC input validation now runs for all requests including unauthenticated endpoints (#63)
- Cascade revocation on `deleteAttestation` — revokes all active viewing grants for the deleted attestation (#58)

### Changed
- `membership.ts` (662 lines) decomposed into per-lifecycle modules under `src/community/membership/` (#62)
- `listMembers` lexicon bumped to revision 3 (adds required `displayName`, optional `avatarUrl`)
- `listAttestations` lexicon bumped to revision 2 (adds required `subjectDisplayName`, optional `subjectAvatarUrl`)

## [0.1.0] - 2026-03-28

### Added

- **PDS Server**: Express.js + TypeScript + PostgreSQL backend with XRPC routing
- **Identity**: `did:plc` and `did:web` support with real PLC directory registration
- **Repository Engine**: Real MST repos wrapping `@atproto/repo` with signed commits and CAR export
- **Authentication**: JWT access tokens, refresh token rotation with reuse detection, session management
- **Authorization**: Role-based access control (admin, moderator, partner-manager, auditor, user)
- **Registration**: Invite-only with moderator approval workflow
- **Communities**: Create, join, leave, manage members, role management, attestations
- **AT Protocol Compliance**: suspend, unsuspend, takedown, export, transfer for both accounts and communities
- **User Lifecycle**: deactivate, activate, export, delete (ATProto-compatible)
- **External Identity Keys**: Cross-network identity bridging (Ed25519, X25519, secp256k1, P256)
- **Partner API**: Trusted third-party app registration with per-key rate limiting
- **SDK**: `@open-federation/sdk` zero-dependency browser library (ESM + CJS + IIFE)
- **Web UI**: Next.js 15 admin dashboard with shadcn/ui, React Query, kbar command palette
- **CLI**: `ofc` command-line tool following clig.dev conventions
- **PLC Directory**: Standalone `plc-server/` service for self-hosted DID resolution
- **Security**: AES-256-GCM key encryption at rest, rate limiting, audit logging
- **Federation**: `sync.getRepo` CAR stream, well-known endpoints (did.json, webfinger)
- **Profiles**: Standard `app.bsky.actor.profile` + custom collection aggregation
