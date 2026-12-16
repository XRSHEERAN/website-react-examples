// Meta Pixel ecommerce event helpers.
// PageView is wired in public/index.html. The helpers below are not wired yet:
// this app has no product, search, cart, checkout, or order flow to call them
// from. Call each one from the matching shoe-store trigger when it exists:
// ViewContent on product detail view, Search on search submit, AddToCart on
// add-to-cart click, InitiateCheckout on checkout start, AddPaymentInfo on
// payment info submit, and Purchase only after an order is confirmed.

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

function track(event: string, params?: object): void {
  if (typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq("track", event, params);
  }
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
