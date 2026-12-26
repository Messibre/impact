/** The design tokens. Pages use these names, never raw colours. */
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      white: "#ffffff",
      black: "#000000",
      // Text, and the dark stage on which the founder's story stands.
      ink: { DEFAULT: "#1b2738", soft: "#46546a", deep: "#121b28" },
      // The table everything lies on, and the paper of the public record.
      desk: "#e8ebf0",
      sheet: "#ffffff",
      // hair: quiet dividers. line: borders of controls, at least 3:1 on paper and desk.
      hair: "#c9d0da",
      line: "#6f7d91",
      // Text on the dark stage.
      stage: { text: "#f4f6f9", soft: "#b7c2d1", line: "#3b4a60" },
      // Green has one meaning: checked just now, and correct.
      verified: { DEFAULT: "#136b43", soft: "#e2f1e8" },
      // Revoked, wrong, failed, delete.
      stop: { DEFAULT: "#a12424", soft: "#fbeae8" },
      // Please read this before you go on.
      care: { DEFAULT: "#7a4a00", soft: "#fdf1da" },
    },
    borderRadius: { none: "0", sm: "3px", DEFAULT: "6px", full: "9999px" },
    boxShadow: { none: "none", sheet: "0 1px 1px rgb(27 39 56 / 0.10), 0 14px 30px -18px rgb(27 39 56 / 0.45)" },
    extend: {
      fontFamily: {
        // The document: headings, values of the record, the founder's sentence.
        serif: ['"Source Serif 4 Variable"', "Georgia", '"Noto Serif Ethiopic"', "serif"],
        // Everything you press, fill in or are told.
        sans: ['"Atkinson Hyperlegible Next Variable"', "system-ui", '"Noto Sans Ethiopic"', "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        display: ["clamp(2.125rem, 1.4rem + 3.2vw, 3.75rem)", { lineHeight: "1.08", letterSpacing: "-0.015em" }],
        title: ["clamp(1.625rem, 1.35rem + 1.2vw, 2.25rem)", { lineHeight: "1.18", letterSpacing: "-0.01em" }],
        heading: ["1.375rem", { lineHeight: "1.3" }],
      },
      maxWidth: { page: "70rem", text: "38rem" },
      minHeight: { 11: "2.75rem", 14: "3.5rem" },
      minWidth: { 11: "2.75rem" },
    },
  },
  plugins: [],
};
