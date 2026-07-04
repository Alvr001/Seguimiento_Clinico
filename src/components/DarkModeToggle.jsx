import { Moon, Sun } from "lucide-react";

function DarkModeToggle({ darkMode, setDarkMode }) {
  return (
    <button
      onClick={() => setDarkMode((prev) => !prev)}
      aria-label={darkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-sky-100 dark:hover:bg-gray-600 transition-colors text-sm font-medium"
    >
      {darkMode ? <Sun size={16} /> : <Moon size={16} />}
      {darkMode ? "Claro" : "Oscuro"}
    </button>
  );
}

export default DarkModeToggle;
