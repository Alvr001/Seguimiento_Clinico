import { PawPrint, LineChart, Stethoscope } from "lucide-react";

function Sidebar({ userType }) {
  const items =
    userType === "vet"
      ? [
          { label: "Pacientes", icon: Stethoscope },
          { label: "Estadísticas", icon: LineChart },
        ]
      : [{ label: "Evaluar mi perro", icon: PawPrint }];

  return (
    <div className="w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 p-4 flex flex-col">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-4 px-2">
        {userType === "vet" ? "Menú veterinario" : "Menú dueño"}
      </h2>
      <nav className="flex flex-col gap-1">
        {items.map(({ label, icon: Icon }) => (
          <button
            key={label}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-sky-50 dark:hover:bg-gray-700 hover:text-sky-700 dark:hover:text-sky-300 transition-colors text-left"
          >
            <Icon size={18} className="text-sky-600 dark:text-sky-400" />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default Sidebar;
