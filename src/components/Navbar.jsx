import { LogOut } from "lucide-react";
import DarkModeToggle from "./DarkModeToggle";
import { useDarkMode } from "../lib/useDarkMode";

// Marca: una huella + línea de pulso, el elemento distintivo de ParvoTracker
function PawPulseMark({ className }) {
  return (
    <svg viewBox="0 0 40 32" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 20 H10 L13 12 L17 26 L21 8 L25 22 L28 16 H38" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Navbar({ setIsLoggedIn, userType }) {
  const [darkMode, setDarkMode] = useDarkMode();

  return (
    <div className="flex justify-between items-center bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
      <div className="flex items-center gap-3">
        <PawPulseMark className="w-8 h-6 text-sky-600 dark:text-sky-300" />
        <div>
          <h2 className="text-lg font-display font-semibold text-sky-800 dark:text-sky-200 leading-tight">
            {userType === "vet" ? "Panel Veterinario" : "Panel del Dueño"}
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">ParvoTracker · seguimiento clínico</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <DarkModeToggle darkMode={darkMode} setDarkMode={setDarkMode} />
        <button
          onClick={() => setIsLoggedIn(false)}
          className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
        >
          <LogOut size={16} />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

export default Navbar;
