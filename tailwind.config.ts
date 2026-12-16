import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        serif: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        obsidian: {
          950: "#090907",
          900: "#0d0d0b",
          850: "#141410",
          800: "#1a1a15",
          700: "#24231b",
          600: "#353226",
        },
        gold: {
          DEFAULT: "#c9a84c",
          bright: "#e8c97a",
          dim: "#7a6330",
          muted: "rgba(201, 168, 76, 0.16)",
          strong: "rgba(201, 168, 76, 0.32)",
        },
        ivory: {
          headline: "#fbf7ef",
          primary: "#f5f0e8",
          secondary: "#d4cfc4",
          muted: "#928a79",
        },
        // Harmonized legacy aliases so workspace pages inherit the obsidian-gold system seamlessly
        navy: {
          950: "#0d0d0b",
          900: "#141410",
          850: "#181712",
          800: "#1f1d16",
          700: "#2c291f",
          600: "#3e392b",
        },
        brand: {
          cyan: "#c9a84c",
          cyanGlow: "#e8c97a",
          violet: "#b38f38",
          violetGlow: "#e8c97a",
          blue: "#c9a84c",
        },
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "hero-glow":
          "radial-gradient(ellipse 75% 55% at 50% -15%, rgba(201, 168, 76, 0.14), rgba(232, 201, 122, 0.05), transparent 72%)",
        "atelier-pinstripes":
          "linear-gradient(180deg, rgba(13,13,11,0.84), rgba(13,13,11,0.98)), repeating-linear-gradient(90deg, rgba(201,168,76,0.032) 0 1px, transparent 1px 96px)",
      },
      boxShadow: {
        glass: "0 28px 80px rgba(0, 0, 0, 0.45)",
        "glass-sm": "0 14px 36px rgba(0, 0, 0, 0.34)",
        "glass-glow":
          "0 0 0 1px rgba(201, 168, 76, 0.32), 0 28px 80px rgba(0, 0, 0, 0.48)",
        "gold-halo":
          "0 0 0 1px #e8c97a, 0 0 0 8px rgba(232, 201, 122, 0.08), 0 0 34px rgba(232, 201, 122, 0.38)",
      },
      animation: {
        "pulse-subtle": "pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "marquee-slow": "marquee-scroll 48s linear infinite",
        "fw-drift": "fw-drift 80s linear infinite",
        "fade-in": "fadeIn 0.2s ease-out forwards",
        fadeIn: "fadeIn 0.2s ease-out forwards",
      },
      keyframes: {
        "marquee-scroll": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "fw-drift": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
