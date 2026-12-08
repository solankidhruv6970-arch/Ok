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

  return "";
}

export function buildApiUrl(path: string, customServerUrl?: string): string | null {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl(customServerUrl);

  if (base) {
    return `${base}${normalizedPath}`;
  }

  if (isNativeApp()) {
    return null;
  }

  return normalizedPath;
}

export function buildLiveWsUrl(customServerUrl?: string, serverToken?: string): string | null {
  let wsBase: string | null = null;
  const base = getApiBaseUrl(customServerUrl);

  if (base) {
    try {
      const parsed = new URL(base);
      const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
      wsBase = `${wsProtocol}//${parsed.host}/api/live-ws`;
    } catch {
      return null;
    }
  } else if (isNativeApp()) {
    return null;
  } else {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    wsBase = `${protocol}//${window.location.host}/api/live-ws`;
  }

  const cleanToken = (serverToken || "").trim();
  if (cleanToken && wsBase) {
    return `${wsBase}?token=${encodeURIComponent(cleanToken)}`;
  }
  return wsBase;
}
