import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        corp: { DEFAULT: "#1c3a5e", ice: "#2a4d7a", red: "#ff3b38" },
        runner: { DEFAULT: "#5e1c3a", rig: "#7a2a4d", blue: "#00d1ff" },
        ink: "#0b0e14",
        panel: "#141924",
        line: "#2a3240",
        accent: "#e0a72e",
        success: "#22c55e",
        /** Text on the dark table, brightest first. */
        fg: { DEFAULT: "#e7e9ee", soft: "#c3c9d6", muted: "#9aa3b8", faint: "#7a8296", dim: "#6b7385" },
      },
      /**
       * Everything layered over the table, bottom to top. Use one of these for a
       * new page-level layer and put it in its place here; numbers inside a
       * card or panel (its own stacking context) stay plain.
       */
      zIndex: {
        "hand-peek": "5",
        "card-menu": "20",
        "target-reticle": "21",
        "run-backdrop": "22",
        "run-scene": "24",
        "top-band": "25",
        "bottom-band": "30",
        "access-panel": "30",
        "ai-reveal": "35",
        "turn-banner": "36",
        "run-result-aside": "38",
        toasts: "40",
        "turn-recap": "40",
        "card-picker": "40",
        "hover-zoom": "45",
        "score-moment": "55",
        controls: "60",
        tip: "60",
        // A first-game hint at the top right on a phone (`FirstGameHint`'s `atTop`), over the turn controls and piles it overlaps.
        "hint-raised": "61",
        prompt: "65",
        "hover-zoom-stacked": "66",
        "run-result": "70",
        "menu-backdrop": "70",
        menu: "71",
        "drawer-backdrop": "72",
        drawer: "73",
        "pile-viewer": "75",
        "pile-viewer-zoom": "76",
        dialog: "80",
        "game-over": "90",
      },
    },
  },
  plugins: [],
};

export default config;
