import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        corp: { DEFAULT: "#1c3a5e", ice: "#2a4d7a", red: "#ff3b38" },
        runner: { DEFAULT: "#5e1c3a", rig: "#7a2a4d", blue: "#00d1ff" },
        ink: "#0b0e14",
        panel: "#141924",
        line: "#2a3240",
        accent: "#e0a72e",
        success: "#22c55e",
      },
    },
  },
  plugins: [],
};

export default config;
