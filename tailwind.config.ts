import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        whatsapp: {
          header: "#008069",
          darkHeader: "#075E54",
          bg: "#EFEAE2",
          userBubble: "#D9FDD3",
          aiBubble: "#FFFFFF",
          tick: "#53BDEB",
          accent: "#25D366",
          // Authentic WhatsApp Dark palette
          nightBg: "#0B141A",
          nightSidebar: "#111B21",
          nightPanel: "#202C33",
          nightBorder: "#2A3942",
          nightUserBubble: "#005C4B",
          nightAiBubble: "#202C33",
        },
        alumnx: {
          indigo: "#4F46E5",
          violet: "#7C3AED",
        },
      },
      keyframes: {
        fadeSlideUp: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "fade-slide-up": "fadeSlideUp 180ms cubic-bezier(0.22, 1, 0.36, 1)",
        "fade-in": "fadeIn 150ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
