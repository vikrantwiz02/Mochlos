/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      typography: (theme) => ({
        invert: {
          css: {
            "--tw-prose-body": theme("colors.gray[300]"),
            "--tw-prose-headings": theme("colors.white"),
            "--tw-prose-lead": theme("colors.gray[400]"),
            "--tw-prose-links": theme("colors.indigo[400]"),
            "--tw-prose-code": theme("colors.indigo[300]"),
            "--tw-prose-pre-bg": theme("colors.gray[800]"),
          },
        },
      }),
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
