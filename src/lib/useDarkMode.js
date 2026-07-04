import { useEffect, useState } from "react";

// Hook simple para modo oscuro real: persiste en localStorage y aplica la clase
// "dark" en <html>, que es lo que Tailwind necesita con darkMode: "class".
export function useDarkMode() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem("darkMode");
    if (saved !== null) return saved === "true";
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem("darkMode", String(darkMode));
  }, [darkMode]);

  return [darkMode, setDarkMode];
}
