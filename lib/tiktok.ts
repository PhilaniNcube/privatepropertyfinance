export const TIKTOK_PIXEL_ID = "DCIG4FJC77UD1F5EFGJG";

type TikTokPixel = {
  page: () => void;
  track: (event: string, params?: Record<string, unknown>) => void;
  identify: (params: Record<string, unknown>) => void;
  holdConsent: () => void;
  grantConsent: () => void;
  revokeConsent: () => void;
  load: (pixelId: string, options?: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    TiktokAnalyticsObject?: string;
    ttq?: TikTokPixel;
  }
}

export const updateTikTokConsent = (granted: boolean) => {
  if (typeof window === "undefined" || !window.ttq) return;
  if (granted) {
    window.ttq.grantConsent();
  } else {
    window.ttq.revokeConsent();
  }
};

export const trackTikTokPageView = () => {
  if (typeof window === "undefined" || !window.ttq) return;
  window.ttq.page();
};
