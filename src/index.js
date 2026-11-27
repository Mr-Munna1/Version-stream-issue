import { MongoClient } from "mongodb";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type",
  "cache-control": "public, max-age=60, stale-while-revalidate=300"
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}

function normalizePolicy(doc, requestedTrack) {
  if (!doc) return null;

  const latestVersionCode = Number(doc.latestVersionCode);
  const minimumSupportedVersionCode = Number(doc.minimumSupportedVersionCode);

  if (!Number.isSafeInteger(latestVersionCode) || latestVersionCode < 1) {
    throw new Error("Invalid latestVersionCode in version policy");
  }
  if (!Number.isSafeInteger(minimumSupportedVersionCode) ||
      minimumSupportedVersionCode < 1 ||
      minimumSupportedVersionCode > latestVersionCode) {
    throw new Error("Invalid minimumSupportedVersionCode in version policy");
  }

  const releaseType = String(doc.releaseType || "mini").toLowerCase();
  if (!["major", "mini"].includes(releaseType)) {
    throw new Error("releaseType must be major or mini");
  }

  return {
    latestVersionCode,
    minimumSupportedVersionCode,
    versionName: String(doc.versionName || ""),
    releaseType,
    releaseNotes: String(doc.releaseNotes || ""),
    updateUrl: String(doc.updateUrl || ""),
    track: requestedTrack,
    updatedAt: doc.updatedAt || null
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: JSON_HEADERS });
    }
    if (request.method !== "GET") {
      return json({ ok: false, error: "Method not allowed" }, 405);
    }
    if (url.pathname === "/health") {
      return json({ ok: true, service: "castdoo-version-stream" });
    }
    if (url.pathname !== "/v1/version") {
      return json({ ok: false, error: "Not found" }, 404);
    }
    if (!env.MONGODB_URI) {
      return json({ ok: false, error: "Version service is not configured" }, 503);
    }

    const track = (url.searchParams.get("track") || "stable").toLowerCase();
    if (!["stable", "beta"].includes(track)) {
      return json({ ok: false, error: "track must be stable or beta" }, 400);
    }

    const client = new MongoClient(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      maxPoolSize: 1
    });

    try {
      await client.connect();
      const database = client.db(env.MONGODB_DB || "castdoo");
      const collection = database.collection(env.VERSION_COLLECTION || "version_policies");
      const doc = await collection.findOne(
        { _id: track },
        { projection: {
          _id: 0,
          latestVersionCode: 1,
          minimumSupportedVersionCode: 1,
          versionName: 1,
          releaseType: 1,
          releaseNotes: 1,
          updateUrl: 1,
          updatedAt: 1
        } }
      );

      if (!doc) {
        return json({ ok: false, error: "No version policy configured for this track" }, 404);
      }

      const policy = normalizePolicy(doc, track);
      return json({ ok: true, policy });
    } catch (error) {
      console.error("Version lookup failed:", error?.message || "unknown error");
      return json({ ok: false, error: "Unable to read version policy" }, 503, {
        "cache-control": "no-store"
      });
    } finally {
      await client.close().catch(() => {});
    }
  }
};
