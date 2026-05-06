/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f4ff",
          100: "#dde6ff",
          200: "#bcd3ff",
          300: "#8abaff",
          400: "#5a8fff",
          500: "#3b6fff",
          600: "#2b5ae8",
          700: "#2347c4",
          800: "#1e3a9e",
          900: "#1c327d",
        },
      },
    },
  },
  plugins: [],
};
