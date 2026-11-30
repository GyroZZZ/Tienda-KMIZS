"use client";

import Script from "next/script";
import { useSyncExternalStore } from "react";

import {
  getConsent,
  getServerConsent,
  subscribeConsent,
} from "@/components/analytics/consent-store";

/**
 * Google Analytics 4, cargado solo con consentimiento.
 *
 * El stub de `gtag` se define en el layout con `beforeInteractive`, así que los
 * eventos que ocurren al montar la página (por ejemplo `view_item`) quedan en
 * `dataLayer` y no se pierden mientras llega el script.
 *
 * Sin aceptación no se descarga nada de Google y `lib/analytics.ts` descarta
 * los eventos.
 */
export function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  const consent = useSyncExternalStore(subscribeConsent, getConsent, getServerConsent);

  if (consent !== "granted") return null;

  return (
    <>
      <Script
        id="ga4-src"
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-config" strategy="afterInteractive">
        {`gtag('js', new Date());gtag('config','${measurementId}',{anonymize_ip:true});`}
      </Script>
    </>
  );
}
