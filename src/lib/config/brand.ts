export const BRAND_CONFIG = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "TuneBridge",
  tagline:
    process.env.NEXT_PUBLIC_BRAND_TAGLINE ||
    "Live music lessons where every chord is visible.",
  domain: process.env.NEXT_PUBLIC_BRAND_DOMAIN || "tunebridge.io",
  supportEmail:
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@tunebridge.io",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
} as const;

export const INSTRUMENT_CATALOG = [
  { id: "guitar", name: "Guitar", category: "Strings", support: "full" },
  { id: "piano", name: "Piano", category: "Keys", support: "full" },
  { id: "ukulele", name: "Ukulele", category: "Strings", support: "beta" },
  { id: "bass", name: "Bass Guitar", category: "Strings", support: "beta" },
  { id: "violin", name: "Violin", category: "Bowed", support: "planned" },
  { id: "vocals", name: "Vocals", category: "Voice", support: "planned" },
  { id: "drums", name: "Drums", category: "Percussion", support: "planned" },
  { id: "cello", name: "Cello", category: "Bowed", support: "planned" },
  { id: "sax", name: "Saxophone", category: "Wind", support: "planned" },
  { id: "flute", name: "Flute", category: "Wind", support: "planned" },
] as const;

export const GENRE_CATALOG = [
  "Pop",
  "Acoustic & Folk",
  "Classical",
  "Jazz",
  "Blues",
  "Rock",
  "Indie",
  "R&B / Soul",
  "Film Score",
  "Bossa Nova & Latin",
  "Electronic / Synth",
  "Worship & Gospel",
] as const;

export const COUNTRY_CATALOG = [
  { code: "US", name: "United States", defaultCurrency: "USD", defaultTz: "America/New_York" },
  { code: "GB", name: "United Kingdom", defaultCurrency: "GBP", defaultTz: "Europe/London" },
  { code: "DE", name: "Germany", defaultCurrency: "EUR", defaultTz: "Europe/Berlin" },
  { code: "FR", name: "France", defaultCurrency: "EUR", defaultTz: "Europe/Paris" },
  { code: "ES", name: "Spain", defaultCurrency: "EUR", defaultTz: "Europe/Madrid" },
  { code: "JP", name: "Japan", defaultCurrency: "JPY", defaultTz: "Asia/Tokyo" },
  { code: "BR", name: "Brazil", defaultCurrency: "BRL", defaultTz: "America/Sao_Paulo" },
  { code: "CA", name: "Canada", defaultCurrency: "CAD", defaultTz: "America/Toronto" },
  { code: "AU", name: "Australia", defaultCurrency: "AUD", defaultTz: "Australia/Sydney" },
  { code: "IN", name: "India", defaultCurrency: "INR", defaultTz: "Asia/Kolkata" },
  { code: "SG", name: "Singapore", defaultCurrency: "SGD", defaultTz: "Asia/Singapore" },
  { code: "KR", name: "South Korea", defaultCurrency: "KRW", defaultTz: "Asia/Seoul" },
] as const;

export const TIMEZONE_OPTIONS = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Europe/Madrid",
  "Europe/Zurich",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Australia/Sydney",
  "Pacific/Auckland",
] as const;

export const LANGUAGE_OPTIONS = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "es", name: "Spanish", nativeName: "Español" },
  { code: "de", name: "German", nativeName: "Deutsch" },
  { code: "fr", name: "French", nativeName: "Français" },
  { code: "ja", name: "Japanese", nativeName: "日本語" },
  { code: "pt", name: "Portuguese", nativeName: "Português" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "ko", name: "Korean", nativeName: "한국어" },
] as const;
