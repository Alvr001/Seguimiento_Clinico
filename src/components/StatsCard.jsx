// Estilo "signo vital": etiqueta pequeña arriba, número grande en mono abajo —
// coherente con una app de monitoreo clínico, no un dashboard de ventas genérico.
function StatsCard({ title, value, accent = "sky" }) {
  const accentClass = {
    sky: "border-l-sky-500",
    red: "border-l-red-500",
    green: "border-l-green-500",
    yellow: "border-l-yellow-500",
  }[accent] || "border-l-sky-500";

  return (
    <div className={`card border-l-4 ${accentClass}`}>
      <h3 className="text-xs uppercase tracking-wide font-medium text-gray-500 dark:text-gray-400">{title}</h3>
      <p className="text-3xl font-clinical font-semibold text-gray-800 dark:text-gray-100 mt-1">{value}</p>
    </div>
  );
}

export default StatsCard;
