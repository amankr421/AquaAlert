export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: { display: ["Sora", "sans-serif"], sans: ["Manrope", "system-ui", "sans-serif"] },
      colors: { good: "#34d399", moderate: "#fbbf24", poor: "#fb7185", ink: "#04141c" },
    },
  },
  plugins: [],
};
