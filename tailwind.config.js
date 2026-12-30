/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontSize: {
        xs: ["calc(0.75rem * var(--app-font-scale, 1))", { lineHeight: "1.4" }],
        sm: ["calc(0.875rem * var(--app-font-scale, 1))", { lineHeight: "1.43" }],
        base: ["calc(1rem * var(--app-font-scale, 1))", { lineHeight: "1.5" }],
        lg: ["calc(1.125rem * var(--app-font-scale, 1))", { lineHeight: "1.45" }],
        xl: ["calc(1.25rem * var(--app-font-scale, 1))", { lineHeight: "1.4" }],
        "2xl": ["calc(1.5rem * var(--app-font-scale, 1))", { lineHeight: "1.33" }],
        "3xl": ["calc(1.875rem * var(--app-font-scale, 1))", { lineHeight: "1.25" }],
      },
    },
  },
  plugins: [],
};
