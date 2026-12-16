// Meta Pixel + Conversions API ecommerce event helpers.
// PageView is wired browser-only in public/index.html. Each helper below
// generates one event_id, fires the browser Pixel with it, and posts the
// same event to /api/meta-capi, which forwards it server-side so Meta can
// deduplicate the pair. The helpers are not wired yet: this app has no
// product, search, cart, checkout, or order flow to call them from. Call
// each one from the matching shoe-store trigger when it exists: ViewContent
// on product detail view, Search on search submit, AddToCart on add-to-cart
// click, InitiateCheckout on checkout start, AddPaymentInfo on payment info
// submit, and Purchase only after an order is confirmed.

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

export interface CommerceParams {
  content_ids: string[];
  content_type?: string;
  value?: number;
  currency?: string;
  num_items?: number;
}

export interface SearchParams {
  search_string: string;
  content_ids?: string[];
  content_type?: string;
}

export interface PurchaseParams extends CommerceParams {
  value: number;
  currency: string;
}

function createEventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function track(event: string, params: object): void {
  if (typeof window === "undefined") return;
  const eventId = createEventId();
  if (typeof window.fbq === "function") {
    window.fbq("track", event, params, { eventID: eventId });
  }
  // Server copy for Conversions API deduplication. Fire and forget: a
  // failed server send must never break the shopping flow.
  fetch("/api/meta-capi", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event_name: event,
      event_id: eventId,
      event_source_url: window.location.href,
      custom_data: params,
    }),
    keepalive: true,
  }).catch(() => undefined);
}

function withDefaults(params: CommerceParams): CommerceParams {
  return { content_type: "product", currency: "USD", ...params };
}

export const trackViewContent = (params: CommerceParams): void =>
  track("ViewContent", withDefaults(params));

export const trackSearch = (params: SearchParams): void =>
  track("Search", { content_type: "product", ...params });

export const trackAddToCart = (params: CommerceParams): void =>
  track("AddToCart", withDefaults(params));

export const trackInitiateCheckout = (params: CommerceParams): void =>
  track("InitiateCheckout", withDefaults(params));

export const trackAddPaymentInfo = (params: CommerceParams): void =>
  track("AddPaymentInfo", withDefaults(params));

export const trackPurchase = (params: PurchaseParams): void =>
  track("Purchase", withDefaults(params));
