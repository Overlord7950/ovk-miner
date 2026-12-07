import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ovk: {
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          300: "#86efac",
          400: "#4ade80",
          500: "#22c55e",
          600: "#16a34a",
          700: "#15803d",
          800: "#166534",
          900: "#14532d",
          950: "#052e16",
        },
        // Палитра выровнена под pixel-art (RollerCoin-style): глубокий navy + контрастные акценты
        dark: {
          bg: "#161827",
          card: "#232640",
          border: "#363a5c",
          text: "#e8ecff",
          muted: "#8a90b8",
        },
        px: {
          outline: "#0d0e17",
          bg: "#161827",
          panel: "#252842",
          "panel-2": "#2f3354",
          "panel-hi": "#3c416a",
          green: "#3ee07a",
          "green-dk": "#1f9e50",
          yellow: "#ffc93c",
          "yellow-dk": "#c98a12",
          cyan: "#34d1ff",
          "cyan-dk": "#1a8fc2",
          red: "#ff4d5e",
          "red-dk": "#b8232f",
          purple: "#a970ff",
          "purple-dk": "#6c3cc4",
        },
        room: {
          wall: "#1e3a5f",
          "wall-dark": "#0f2744",
          floor: "#2d1f1a",
          "floor-light": "#3d2f2a",
          frame: "#0a1929",
          shelf: "#3d4f5f",
          "shelf-dark": "#2a3a4a",
          rack: "#1a2530",
          "rack-dark": "#0f1a25",
          metal: "#4a5568",
        },
      },
      fontFamily: {
        pixel: ["var(--font-pixel)", "ui-monospace", "monospace"],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "spin-slow": "spin 8s linear infinite",
        glow: "glow 2s ease-in-out infinite alternate",
      },
      keyframes: {
        glow: {
          "0%": { boxShadow: "0 0 5px rgba(34, 197, 94, 0.5)" },
          "100%": { boxShadow: "0 0 20px rgba(34, 197, 94, 0.8)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
