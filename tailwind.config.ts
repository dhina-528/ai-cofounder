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
        "fade-in": "fadeIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        fadeIn: "fadeIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "float-3d": "float3d 6s cubic-bezier(0.45, 0, 0.55, 1) infinite",
        "orbit-slow": "orbitSlow 16s linear infinite",
        "orbit-reverse": "orbitReverse 12s linear infinite",
        "cube-spin": "cubeSpin 14s linear infinite",
        "radar-sweep": "radarSweep 3.4s linear infinite",
        "pulse-ring": "pulseRing 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite",
        "bars-eq": "barsEq 1.2s ease-in-out infinite",
        "deploy-pop": "deployPop 0.75s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "scan-sweep": "scanSweep 3.6s cubic-bezier(0.4, 0, 0.2, 1) infinite",
        "spin-3d-slow": "spin3dSlow 10s linear infinite",
        "glow-breathe": "glowBreathe 3.2s ease-in-out infinite",
        "aura-drift": "auraDrift 14s ease-in-out infinite",
        "card-enter": "cardEnterStagger 0.55s cubic-bezier(0.22, 1, 0.36, 1) both",
        "gold-border-pulse": "goldBorderPulse 3.6s ease-in-out infinite",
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
          "0%": { opacity: "0", transform: "translateY(8px) scale(0.985)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        float3d: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) rotateX(0deg)" },
          "50%": { transform: "translate3d(0, -8px, 14px) rotateX(4deg)" },
        },
        orbitSlow: {
          "0%": { transform: "rotateX(66deg) rotateY(14deg) rotateZ(0deg)" },
          "100%": { transform: "rotateX(66deg) rotateY(14deg) rotateZ(360deg)" },
        },
        orbitReverse: {
          "0%": { transform: "rotateX(58deg) rotateY(-22deg) rotateZ(360deg)" },
          "100%": { transform: "rotateX(58deg) rotateY(-22deg) rotateZ(0deg)" },
        },
        cubeSpin: {
          "0%": { transform: "rotateX(-18deg) rotateY(0deg)" },
          "50%": { transform: "rotateX(16deg) rotateY(180deg)" },
          "100%": { transform: "rotateX(-18deg) rotateY(360deg)" },
        },
        radarSweep: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.65) translateZ(0px)", opacity: "0.85" },
          "100%": { transform: "scale(1.55) translateZ(26px)", opacity: "0" },
        },
        barsEq: {
          "0%, 100%": { transform: "scaleY(0.45)" },
          "50%": { transform: "scaleY(1)" },
        },
        deployPop: {
          "0%": {
            opacity: "0",
            transform: "perspective(900px) translate3d(0, 26px, -70px) rotateX(18deg) scale(0.88)",
          },
          "65%": {
            opacity: "1",
            transform: "perspective(900px) translate3d(0, -4px, 16px) rotateX(-2deg) scale(1.02)",
          },
          "100%": {
            opacity: "1",
            transform: "perspective(900px) translate3d(0, 0, 0) rotateX(0deg) scale(1)",
          },
        },
        scanSweep: {
          "0%": { transform: "translateY(-100%)", opacity: "0" },
          "15%": { opacity: "0.75" },
          "85%": { opacity: "0.75" },
          "100%": { transform: "translateY(100vh)", opacity: "0" },
        },
        spin3dSlow: {
          "0%": { transform: "rotateX(22deg) rotateY(0deg) rotateZ(0deg)" },
          "50%": { transform: "rotateX(-18deg) rotateY(180deg) rotateZ(180deg)" },
          "100%": { transform: "rotateX(22deg) rotateY(360deg) rotateZ(360deg)" },
        },
        glowBreathe: {
          "0%, 100%": { opacity: "0.45", transform: "scale(0.98)" },
          "50%": { opacity: "0.95", transform: "scale(1.04)" },
        },
        auraDrift: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)", opacity: "0.55" },
          "33%": { transform: "translate3d(2%, -1.5%, 0) scale(1.04)", opacity: "0.72" },
          "66%": { transform: "translate3d(-1.5%, 1%, 0) scale(0.98)", opacity: "0.48" },
        },
        cardEnterStagger: {
          "0%": { opacity: "0", transform: "translate3d(0, 14px, 0) scale(0.99)" },
          "100%": { opacity: "1", transform: "translate3d(0, 0, 0) scale(1)" },
        },
        goldBorderPulse: {
          "0%, 100%": { opacity: "0.35" },
          "50%": { opacity: "0.85" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
