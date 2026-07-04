import { Stethoscope } from "lucide-react";

function ProfileCard() {
  const user = JSON.parse(localStorage.getItem("user")) || {
    name: "Dr. Veterinario",
    especialidad: "Clínica Canina",
  };

  return (
    <div className="card flex items-center gap-4">
      <div className="w-14 h-14 rounded-full bg-sky-100 dark:bg-sky-900 flex items-center justify-center text-sky-600 dark:text-sky-300">
        <Stethoscope size={24} />
      </div>
      <div>
        <h2 className="text-base font-display font-semibold text-gray-800 dark:text-gray-100">{user.name}</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">{user.especialidad || "Clínica Canina"}</p>
      </div>
    </div>
  );
}

export default ProfileCard;
