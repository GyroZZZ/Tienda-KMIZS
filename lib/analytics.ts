/**
 * Eventos del embudo y de contacto.
 *
 * Se envían a Google Analytics 4 y a Meta Pixel solo si la persona aceptó el
 * consentimiento; a Vercel Web Analytics cuando está disponible. Nunca se
 * envían datos personales: solo nombres de producto, cantidades y valores.
 */

import { getConsent } from "@/components/analytics/consent-store";

export type AnalyticsEvent =
  | "view_item"
  | "add_to_cart"
  | "initiate_checkout"
  | "purchase"
  | "whatsapp_click";

export interface AnalyticsPayload {
  value?: number;
  currency?: "COP";
  content_ids?: string[];
  content_name?: string;
  contents?: { id: string; quantity: number; item_price: number }[];
  num_items?: number;
  transaction_id?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
}

type MetaPixel = (...args: unknown[]) => void;

type VercelAnalytics = (
  event: "event",
  data: { name: string; data?: AnalyticsPayload },
) => void;

type Gtag = (command: "event", name: string, params?: Record<string, unknown>) => void;

/** Eventos que Meta reconoce por su nombre; el resto se manda como custom. */
const META_EVENT_NAMES: Partial<Record<AnalyticsEvent, string>> = {
  whatsapp_click: "Contact",
};

/** GA4 usa `begin_checkout` para el paso de checkout. */
const GA4_EVENT_NAMES: Partial<Record<AnalyticsEvent, string>> = {
  initiate_checkout: "begin_checkout",
};

function compact(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
}

function ga4Items(payload: AnalyticsPayload) {
  if (payload.contents?.length) {
    return payload.contents.map((item) => ({
      item_id: item.id,
      price: item.item_price,
      quantity: item.quantity,
    }));
  }

  if (payload.content_ids?.length && payload.content_name) {
    return payload.content_ids.map((id) => ({
      item_id: id,
      item_name: payload.content_name,
      price: payload.value,
      quantity: 1,
    }));
  }

  return undefined;
}

function ga4Params(name: AnalyticsEvent, payload: AnalyticsPayload) {
  return compact({
    currency: payload.currency ?? "COP",
    value: payload.value,
    transaction_id: payload.transaction_id,
    items: ga4Items(payload),
    ...(name === "whatsapp_click" ? { content_name: payload.content_name } : {}),
  });
}

export function trackEvent(name: AnalyticsEvent, payload: AnalyticsPayload = {}): void {
  if (typeof window === "undefined") return;

  const target = window as unknown as {
    fbq?: MetaPixel;
    va?: VercelAnalytics;
    gtag?: Gtag;
  };
  const consent = getConsent();

  if (consent === "granted" && typeof target.fbq === "function") {
    target.fbq("track", META_EVENT_NAMES[name] ?? name, { currency: "COP", ...payload });
  }

  if (typeof target.va === "function") {
    target.va("event", { name, data: payload });
  }

  if (consent === "granted" && typeof target.gtag === "function") {
    target.gtag("event", GA4_EVENT_NAMES[name] ?? name, ga4Params(name, payload));
  }
}
