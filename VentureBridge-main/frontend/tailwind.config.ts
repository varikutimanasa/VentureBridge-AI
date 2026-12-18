import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1.25rem", screens: { "2xl": "1280px" } },
    extend: {
      colors: {
        // Brief palette plus AA text tokens (teal.text, muted.onblue, success.text). Soft SWOT/status tints
        // (green-50, amber-100, red-50, blue-100/#DBEAFE) are deliberate variants; see design.md 12.3.
        brand: { DEFAULT: "#2563EB", dark: "#1D4ED8" },
        navy: "#0F172A",
        teal: { DEFAULT: "#14B8A6", text: "#0F766E" },
        softblue: "#EFF6FF",
        softteal: "#F0FDFA",
        surface: "#F8FAFC",
        ink: "#111827",
        muted: { DEFAULT: "#64748B", foreground: "hsl(var(--muted-foreground))", onblue: "#475569" },
        line: "#E2E8F0",
        success: { DEFAULT: "#16A34A", text: "#15803D" },
        warning: "#F59E0B",
        danger: "#DC2626",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" },
      boxShadow: {
        soft: "0 1px 2px rgb(15 23 42 / .04), 0 4px 16px rgb(15 23 42 / .06)",
        lift: "0 2px 4px rgb(15 23 42 / .05), 0 12px 32px rgb(15 23 42 / .10)",
      },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
      },
      animation: { "accordion-down": "accordion-down 0.2s ease-out", "accordion-up": "accordion-up 0.2s ease-out" },
    },
  },
  plugins: [animate],
};
export default config;
