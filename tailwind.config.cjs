/** Sistema de diseño ParvoTracker — paleta clínica teal/tinta + acento ocre para riesgo */
module.exports = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["Fraunces", "ui-serif", "Georgia", "serif"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // "sky" = color primario de marca (teal clínico)
        sky: {
          50: "#EFF5F3",
          100: "#D9E8E4",
          200: "#B3D1C8",
          300: "#8CBAAC",
          400: "#5B9C89",
          500: "#2B6E64",
          600: "#235850",
          700: "#1C453F",
          800: "#15332F",
          900: "#0E211F",
        },
        // "blue" = tinta secundaria (para datos/gráficos, distinta del primario)
        blue: {
          50: "#EEF2F3",
          100: "#D3DDE0",
          200: "#A7BBC1",
          300: "#7A99A2",
          400: "#4E7783",
          500: "#2C5561",
          600: "#23444E",
          700: "#1B343B",
          800: "#142328",
          900: "#0C1416",
        },
        // "gray" = neutro cálido tipo "papel", no gris frío de plantilla
        gray: {
          50: "#F7F6F2",
          100: "#EFEDE6",
          200: "#E1DDD2",
          300: "#C9C3B4",
          400: "#A9A192",
          500: "#8A8172",
          600: "#6B6456",
          700: "#504A40",
          800: "#37332C",
          900: "#211F1A",
        },
        // "red" = alerta/positivo (ladrillo, no rojo semáforo genérico)
        red: {
          50: "#FBEEEC",
          100: "#F3D3CD",
          200: "#E7A89C",
          300: "#D97D6B",
          400: "#C85846",
          500: "#B23A34",
          600: "#922E29",
          700: "#71241F",
          800: "#4F1815",
          900: "#2E0E0C",
        },
        // "green" = seguro/negativo (oliva clínico, distinto del teal primario)
        green: {
          50: "#F3F6ED",
          100: "#E2EAD3",
          200: "#C6D6A9",
          300: "#A9C17E",
          400: "#86A355",
          500: "#66823A",
          600: "#52682E",
          700: "#3E4F23",
          800: "#2A3618",
          900: "#171E0D",
        },
        // "yellow" = acento de riesgo/atención (ocre, no amarillo default)
        yellow: {
          50: "#FBF3E7",
          100: "#F3DFB9",
          200: "#E9C687",
          300: "#DEA855",
          400: "#CB8B34",
          500: "#B8722E",
          600: "#965D25",
          700: "#74491D",
          800: "#523314",
          900: "#301D0B",
        },
      },
    },
  },
  plugins: [],
};
