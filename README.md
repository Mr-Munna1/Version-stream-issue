# CastDoo Version Stream

Read-only version policy API for CastDoo. Cloudflare Worker serves version metadata from MongoDB Atlas. It does not use Render.

## Endpoints

- `GET /health` — health check
- `GET /v1/version` — Stable policy
- `GET /v1/version?track=beta` — Beta policy

The endpoint is intentionally read-only. It never accepts version-policy writes and never returns database credentials.

## MongoDB setup

Create a dedicated MongoDB database user with **read-only** access to the version-policy collection.

Defaults:
- Database: `castdoo`
- Collection: `version_policies`
- Document `_id`: `stable` or `beta`

Example Stable document:

```json
{
  "_id": "stable",
  "latestVersionCode": 12,
  "minimumSupportedVersionCode": 10,
  "versionName": "1.2.0",
  "releaseType": "mini",
  "releaseNotes": "Performance and stability improvements",
  "updateUrl": "https://example.com/castdoo.apk",
  "updatedAt": "2026-11-27T00:00:00.000Z"
}
```

Create a second document with `_id: "beta"` for the Beta track. Version comparisons must use integer `versionCode` values, not `versionName`.

The Worker reads these fields:
- `latestVersionCode`
- `minimumSupportedVersionCode`
- `versionName`
- `releaseType` (`major` or `mini`)
- `releaseNotes`
- `updateUrl`
- `updatedAt`

## Cloudflare deployment

1. Connect this GitHub repository to Cloudflare Workers Builds, or deploy from a local checkout.
2. Set the Worker secret `MONGODB_URI` to the MongoDB connection string for the dedicated read-only user. Never commit this value.
3. Set Worker variables `MONGODB_DB=castdoo` and `VERSION_COLLECTION=version_policies` if using non-default names.
4. Deploy the Worker.
5. Test `/health`, then `/v1/version` and `/v1/version?track=beta`.

For Atlas network access, allow the Cloudflare Worker egress addresses required by your account/plan. Do not expose a database admin credential. The Worker opens a short-lived MongoDB connection per request; this is suitable for the planned once-per-day client checks. For higher request volume, consider a Durable Object connection holder.

## App integration contract

The app should:
- Read the cached policy immediately on launch.
- Perform at most one successful server check per local day.
- Save a new policy only after a valid successful response.
- Keep using the cached policy when offline or when the Worker is unavailable.
- Enforce a cached mandatory update without waiting for the network.
- Compare installed and remote versions using integer version codes.
- Keep Stable and Beta tracks separate.

This repository only provides the version API. It does not change the CastDoo Android app or deploy the Worker into a Cloudflare account automatically.
