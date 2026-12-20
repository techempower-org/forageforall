/**
 * InstantDB permission rules — push with `npm run perms:push`.
 *
 * Keys to remember:
 *  - All writes require auth. Species are admin-only to write (seed scripts use the admin token,
 *    which bypasses rules).
 *  - Creates must link the caller as owner/author in the same transaction (no posting as someone else).
 *  - Owners may edit their rows' FIELDS but never re-point the owner link (`createdBy` / `author`),
 *    so nobody can hand a row to someone else after creating it.
 *  - Non-owners may update ONLY a listing's report aggregates (submitReport in src/db/actions.ts
 *    writes them as the reporter), within sane bounds.
 *  - Profile stats (badges, pinsCount, confirmsCount) start at zero and can't be self-edited.
 *  - `$default` denies every namespace not listed here, and clients can't create schema attrs
 *    (otherwise any signed-in user could add arbitrary fields via their own rows: measured).
 *    Prod lacks `flags.note` / `flags.createdAt`, so flagListing fails until those two attrs are
 *    created with the admin token (or schema:push). Every other field the client writes exists.
 *
 * Instant rule semantics this relies on (measured on self-hosted Instant, 2026-10-04):
 *  - A link/unlink can arrive with an EMPTY request.modifiedFields, and `.all()` over an empty list is
 *    true, hence every `size(request.modifiedFields) > 0`.
 *  - Do NOT add `allow.link` rules: they REPLACE the update check for link operations, which re-opened
 *    a full ownership takeover in testing.
 *  - `newData.ref(...)` and `request.time.unixMillis()` are not supported, so `lastConfirmedAt`
 *    cannot be bounded against the clock (only to a fixed sanity range, see confirmedAtOk).
 *  - `size()` on a JSON-typed attr (e.g. badges) makes the server error (HTTP 500): use `== []`.
 *  - Omitting an action allows it, so every namespace lists all four.
 *
 * saves / flags are CLOSED for reading (create-only) until the schema is pushed: on the production app
 * the `saves.user` and `flags.author` links point at phantom namespaces (`user`, `author`), not
 * `profiles`, so any `data.ref('user.id')` rule errors (HTTP 400) and the profile screen's
 * `profiles.saves` never resolves anyway. After `npm run schema:push`, reopen them with
 *   saves.view/delete: "auth.id != null && auth.id in data.ref('user.id')"
 *   flags.view:        "auth.isAdmin == true || auth.id in data.ref('author.id')"
 * Known residual (accepted): `listings where createdBy = <id>` still matches an anonymized user's
 *   listings: it only confirms an id already known, and hiding them would remove their map pins.
 * Verified with creek-watch scratch/forage/bin/{perms_ab,code_probe,bypass_probe,link_probe}.py.
 * 2026-10-22 (security scan): staging A/B on a throwaway self-hosted app, 77 checks incl. provenance,
 *   kind, aggregate bounds, import rows, flag author and inverse-side links (a link from the reverse
 *   side, e.g. profiles.createdListings, is checked against the FORWARD row's rule: measured deny under
 *   these rules, ALLOW under allow-all rules).
 */

const changed = "size(request.modifiedFields) > 0";

// Owner may edit fields, never the owner link itself, nor a FROZEN link: which listing a report/comment belongs to.
// A pure relink presents the link label in request.modifiedFields and is authorized ONLY by the source row's update
// rule (the target listing's rule is never consulted: measured 2026-10-05), so without this an author could move
// their report or comment onto ANY listing, skipping that listing's aggregates.
const ownerEdit = (link: string, ...frozen: string[]) =>
  `auth.id != null && auth.id in data.ref('${link}.id') && ${changed} && ${[link, ...frozen]
    .map((f) => `!('${f}' in request.modifiedFields)`)
    .join(" && ")}`;
// Rows by an anonymized author are visible only to that author. Hiding the profile alone is not
// enough: a filter on the raw link (`reports where author = <id>`) still returned their rows (measured).
// `true` OR the string 'true': fail closed if the attr is ever untyped (Cloud's is typed boolean today,
// but on a schema-less app a string "true" made the profile visible: measured).
const anonymized = (expr: string) => `(${expr} == true || ${expr} == 'true')`;
const visibleAuthor = (link: string) =>
  `auth.id in data.ref('${link}.id') || !(true in data.ref('${link}.anonymizeReports') || 'true' in data.ref('${link}.anonymizeReports'))`;
const ownerOf = (link: string) => `auth.id != null && auth.id in data.ref('${link}.id')`;

// Fields any signed-in user may change on any listing (report aggregates, see submitReport).
const REPORT_AGGREGATES = "['currentRipeness','reportCount','stillThereScore','lastConfirmedAt']";
const prevCount = "(data.reportCount == null ? 0 : data.reportCount)";
// Numbers only (#21): `double()` alone also accepts a numeric string. Instant's CEL has no int/double cross
// comparison (`0.5 >= 0` errors: measured 2026-12-19), so range checks go through double() after this.
const isNumber = (v: string) => `type(${v}) in [int, double]`;
// lastConfirmedAt is epoch ms (submitReport/createListing write Date.now()). Rules can't read the clock, so this is
// a sanity range only, 2020-01-01 .. 2100-01-01; the detail screen clamps a future value to "today" (#21).
const confirmedAtOk = (v: string) =>
  `(${isNumber(v)} && double(${v}) >= 1577836800000.0 && double(${v}) <= 4102444800000.0)`;
const stillThereOk = (v: string) => `(${isNumber(v)} && double(${v}) >= 0.0 && double(${v}) <= 1.0)`;
// Bounds on the aggregates, for whoever writes them (a reporter, or the owner editing their pin).
const aggregateBounds = [
  "(!('currentRipeness' in request.modifiedFields) || (newData.currentRipeness >= 0 && newData.currentRipeness <= 4))",
  `(!('stillThereScore' in request.modifiedFields) || ${stillThereOk("newData.stillThereScore")})`,
  `(!('reportCount' in request.modifiedFields) || (newData.reportCount >= ${prevCount} && newData.reportCount <= ${prevCount} + 2))`,
  `(!('lastConfirmedAt' in request.modifiedFields) || ${confirmedAtOk("newData.lastConfirmedAt")})`,
].join(" && ");
const aggregatesOnly = [
  "auth.id != null",
  changed,
  `request.modifiedFields.all(f, f in ${REPORT_AGGREGATES})`,
  aggregateBounds,
].join(" && ");

const PROFILE_STATS = "['badges','pinsCount','confirmsCount']";

// Listing kinds: keep in sync with KIND_GLYPH in src/lib/kinds.ts. Clients index glyph tables with
// `kind`, so a kind like "__proto__" crashed the map/browse render for every viewer (security scan
// 2026-10-22, F3–F6); old APKs keep the unguarded lookup, so the server must refuse it too.
const KINDS = "['apple','pear','citrus','berry','stone','nut','fig','grape','herb','veg','flower','mushroom']";
const kindOk = (d: string) => `(${d}.kind == null || ${d}.kind in ${KINDS})`;
// Client-written listing text (#21): strings of bounded size, a status allow-list, exact geohash lengths
// (src/lib/geo.ts toGeohash5/7). Titles are species names (longest 25 chars); NOTES_MAX matches LISTING_NOTES_MAX
// in src/db/actions.ts (the add screen's maxLength). Null stays allowed, as for kind. Checked on create and on
// any owner edit of the field. Admin-token imports bypass rules.
const TITLE_MAX = 120;
const NOTES_MAX = 2000;
const STATUSES = "['active']";
const str = (v: string, op: string) => `(${v} == null || (type(${v}) == string && size(${v}) ${op}))`;
const LISTING_TEXT: [field: string, check: (v: string) => string][] = [
  ["title", (v) => str(v, `<= ${TITLE_MAX}`)],
  ["notes", (v) => str(v, `<= ${NOTES_MAX}`)],
  ["status", (v) => `(${v} == null || ${v} in ${STATUSES})`],
  ["geohash5", (v) => str(v, "== 5")],
  ["geohash7", (v) => str(v, "== 7")],
];
const textOnCreate = LISTING_TEXT.map(([f, ok]) => ok(`data.${f}`)).join(" && ");
const textOnEdit = LISTING_TEXT.map(([f, ok]) => `(!('${f}' in request.modifiedFields) || ${ok(`newData.${f}`)})`).join(
  " && ",
);
// Provenance (source/sourceId/sourceSyncedAt) is written only by the admin-token imports. Clients may
// create community pins and never change provenance, so nobody can dress a pin up as iNaturalist,
// GBIF or city data (F8, F9). Aggregates start where createListing puts them (one report).
// Null/missing source and kind stay allowed on purpose: pins from clients older than the `source` and
// `kind` fields are community pins without them. `== null` is also what a missing attr reads as.
const listingCreate = [
  ownerOf("createdBy"),
  "(data.source == null || data.source == 'community')",
  "data.sourceId == null",
  "data.sourceSyncedAt == null",
  kindOk("data"),
  "(data.reportCount == null || (data.reportCount >= 0 && data.reportCount <= 1))",
  "(data.currentRipeness == null || (data.currentRipeness >= 0 && data.currentRipeness <= 4))",
  `(data.stillThereScore == null || ${stillThereOk("data.stillThereScore")})`,
  `(data.lastConfirmedAt == null || ${confirmedAtOk("data.lastConfirmedAt")})`,
  textOnCreate,
].join(" && ");
// Owners edit and delete only community pins. An imported row (any other source) can carry a
// createdBy link only through a create racing the seed at a derived id; the seed skips ids that already
// have an owner and unlinks one that appears during its write, and until then this keeps that owner
// from changing or deleting the import (F7). Report aggregates stay open to every signed-in user on
// every row, imports included (that's submitReport), within aggregateBounds.
const communityRow = "(data.source == null || data.source == 'community')";
const listingOwnerEdit = `${ownerEdit("createdBy", "source", "sourceId", "sourceSyncedAt")} && ${communityRow} && (!('kind' in request.modifiedFields) || ${kindOk("newData")}) && ${textOnEdit} && ${aggregateBounds}`;

const rules = {
  $default: {
    allow: {
      $default: "false",
    },
  },
  attrs: {
    allow: {
      create: "false",
    },
  },
  species: {
    allow: {
      view: "true",
      create: "auth.id != null && auth.isAdmin == true",
      update: "auth.isAdmin == true",
      delete: "auth.isAdmin == true",
    },
  },
  listings: {
    allow: {
      view: "true",
      create: listingCreate,
      update: `(${listingOwnerEdit}) || (${aggregatesOnly})`,
      delete: `${ownerOf("createdBy")} && ${communityRow}`,
    },
  },
  reports: {
    allow: {
      view: visibleAuthor("author"),
      create: ownerOf("author"),
      update: ownerEdit("author", "listing"),
      delete: ownerOf("author"),
    },
  },
  comments: {
    allow: {
      view: visibleAuthor("author"),
      create: ownerOf("author"),
      update: ownerEdit("author", "listing"),
      delete: ownerOf("author"),
    },
  },
  profiles: {
    allow: {
      // "Anonymize my reports" hides you from others EVERYWHERE (reports, comments, listing creator):
      // an anonymized profile is visible only to its owner, so its author links resolve to nothing for
      // anyone else. Without this, any guest could read `reports { author { handle } }` (measured).
      view: `auth.id == data.id || !${anonymized("data.anonymizeReports")}`,
      // A profile's id is its user's id (useAuthedProfile); nobody creates one for someone else.
      create: [
        "auth.id != null && data.id == auth.id",
        "(data.badges == null || data.badges == [])",
        "(data.pinsCount == null || data.pinsCount == 0)",
        "(data.confirmsCount == null || data.confirmsCount == 0)",
      ].join(" && "),
      update: `auth.id != null && data.id == auth.id && ${changed} && !request.modifiedFields.exists(f, f in ${PROFILE_STATS})`,
      delete: "auth.id != null && data.id == auth.id",
    },
  },
  saves: {
    allow: {
      view: "false",
      create: "auth.id != null",
      update: "false",
      delete: "false",
    },
  },
  flags: {
    allow: {
      view: "auth.isAdmin == true",
      // The author link must be the caller, as for reports and comments: otherwise anyone could file
      // flags in another member's name (security scan 2026-10-22, F1). Where `flags.author` still
      // points at a phantom namespace this rule errors, i.e. fails closed, until schema:push.
      create: `${ownerOf("author")} && (data.resolved == null || data.resolved == false)`,
      update: "auth.isAdmin == true",
      delete: "auth.isAdmin == true",
    },
  },
};

export default rules;
