import { Capacitor } from "@capacitor/core";

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getApiBaseUrl(customServerUrl?: string): string {
  const override = (customServerUrl || "").trim().replace(/\/+$/, "");
  if (override) {
    return override;
  }

  const envUrl = ((import.meta as any).env?.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (envUrl) {
    return envUrl;
  }

  // On web, relative "/api/..." hits the same-origin Express server.
  // On native APK without a configured serverUrl, return "" so callers know no remote server is configured.
  return "";
}

export function buildApiUrl(path: string, customServerUrl?: string): string | null {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl(customServerUrl);

  if (base) {
    return `${base}${normalizedPath}`;
  }

  // Inside native Capacitor WebView, window.location.origin is https://localhost (no local Express server).
  if (isNativeApp()) {
    return null;
  }

  return normalizedPath;
}

export function buildLiveWsUrl(customServerUrl?: string): string | null {
  const base = getApiBaseUrl(customServerUrl);
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProtocol}//${parsed.host}/api/live-ws`;
    } catch {
      return null;
    }
  }

  if (isNativeApp()) {
    return null;
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/live-ws`;
}
