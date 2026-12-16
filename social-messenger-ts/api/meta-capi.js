// Meta Conversions API endpoint (serverless).
// Receives commerce events from src/metaPixel.ts and forwards them to Meta
// with the same event_id the browser Pixel used, so Meta deduplicates the
// browser and server copies. The access token is read from the hosting
// secret META_CAPI_ACCESS_TOKEN and must never be committed to the repo.
// Set META_CAPI_TEST_EVENT_CODE only while verifying in Test Events, then
// remove it before production rollout.

const DATASET_ID = process.env.META_PIXEL_ID || "51902524520974";

const ALLOWED_EVENTS = new Set([
  "ViewContent",
  "Search",
  "AddToCart",
  "InitiateCheckout",
  "AddPaymentInfo",
  "Purchase",
]);

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0) {
      cookies[part.slice(0, index).trim()] = part.slice(index + 1).trim();
    }
  }
  return cookies;
}

function sanitizeCustomData(input) {
  if (!input || typeof input !== "object") return undefined;
  const output = {};
  if (Array.isArray(input.content_ids)) {
    output.content_ids = input.content_ids.filter(
      (value) => typeof value === "string",
    );
  }
  if (typeof input.content_type === "string") {
    output.content_type = input.content_type;
  }
  if (typeof input.value === "number" && Number.isFinite(input.value)) {
    output.value = input.value;
  }
  if (typeof input.currency === "string") output.currency = input.currency;
  if (typeof input.num_items === "number") output.num_items = input.num_items;
  if (typeof input.search_string === "string") {
    output.search_string = input.search_string;
  }
  return Object.keys(output).length > 0 ? output : undefined;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const accessToken = process.env.META_CAPI_ACCESS_TOKEN;
  if (!accessToken) {
    res.status(500).json({ error: "META_CAPI_ACCESS_TOKEN is not set" });
    return;
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: "Invalid JSON body" });
      return;
    }
  }
  if (!body || typeof body !== "object") {
    res.status(400).json({ error: "Missing event body" });
    return;
  }

  const { event_name, event_id, event_source_url } = body;
  if (!ALLOWED_EVENTS.has(event_name)) {
    res.status(400).json({ error: "Unsupported event_name" });
    return;
  }
  if (typeof event_id !== "string" || event_id.length === 0) {
    res.status(400).json({ error: "event_id is required for deduplication" });
    return;
  }
  if (typeof event_source_url !== "string" || event_source_url.length === 0) {
    res.status(400).json({ error: "event_source_url is required" });
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  const forwardedFor = req.headers["x-forwarded-for"];
  const clientIp =
    typeof forwardedFor === "string"
      ? forwardedFor.split(",")[0].trim()
      : req.socket && req.socket.remoteAddress;

  const userData = {};
  if (clientIp) userData.client_ip_address = clientIp;
  if (req.headers["user-agent"]) {
    userData.client_user_agent = req.headers["user-agent"];
  }
  if (cookies._fbp) userData.fbp = cookies._fbp;
  if (cookies._fbc) userData.fbc = cookies._fbc;

  const payload = {
    data: [
      {
        event_name,
        event_time: Math.floor(Date.now() / 1000),
        event_id,
        event_source_url,
        action_source: "website",
        user_data: userData,
        custom_data: sanitizeCustomData(body.custom_data),
      },
    ],
  };
  if (process.env.META_CAPI_TEST_EVENT_CODE) {
    payload.test_event_code = process.env.META_CAPI_TEST_EVENT_CODE;
  }

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${DATASET_ID}/events?access_token=${encodeURIComponent(accessToken)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    res.status(502).json({ error: "Meta rejected the event", detail: result });
    return;
  }
  res.status(200).json({
    events_received: result.events_received,
    fbtrace_id: result.fbtrace_id,
  });
};
