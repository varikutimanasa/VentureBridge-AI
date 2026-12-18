/** Build-time phase constant (design section 5). Mirrors backend/app/core/phase.py. */
export const PHASE = 4;

export const APP_NAME = "VentureBridge AI";
export const TAGLINE = "Validate Your Vision. Build Your Future.";
export const AI_DISCLAIMER = "AI-generated estimate, not verified market data";

export const SOCIAL = {
  linkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN || "",
  x: process.env.NEXT_PUBLIC_SOCIAL_X || "",
  github: process.env.NEXT_PUBLIC_SOCIAL_GITHUB || "",
};
