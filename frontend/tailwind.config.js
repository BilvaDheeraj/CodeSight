/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["Space Grotesk", "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      keyframes: {
        shimmer: {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(220%)" },
        },
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px) rotate(0deg)" },
          "50%": { transform: "translateY(-12px) rotate(2deg)" },
        },
        floatReverse: {
          "0%, 100%": { transform: "translateY(0px) translateX(0px)" },
          "50%": { transform: "translateY(14px) translateX(-10px)" },
        },
        gradientFlow: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        auroraOrbit: {
          "0%": { transform: "translate(0px, 0px) scale(1) rotate(0deg)" },
          "33%": { transform: "translate(45px, -30px) scale(1.08) rotate(4deg)" },
          "66%": { transform: "translate(-35px, 25px) scale(0.95) rotate(-4deg)" },
          "100%": { transform: "translate(0px, 0px) scale(1) rotate(0deg)" },
        },
      },
      animation: {
        shimmer: "shimmer 2.8s ease-in-out infinite",
        marquee: "marquee 32s linear infinite",
        "float-slow": "floatSlow 6.5s ease-in-out infinite",
        "float-reverse": "floatReverse 8s ease-in-out infinite",
        "gradient-flow": "gradientFlow 8s ease infinite",
        "aurora-orbit": "auroraOrbit 16s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
