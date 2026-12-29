import type { Config } from "tailwindcss";

const config: Config = {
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
        },
        alumnx: {
          indigo: "#4F46E5",
          violet: "#7C3AED",
        },
      },
    },
  },
  plugins: [],
};

export default config;
