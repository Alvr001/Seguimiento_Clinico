import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

function PatientTable() {
  const [pacientes, setPacientes] = useState([]);

  // Cargar registros de perros desde el almacenamiento local (enviados por los dueños)
  useEffect(() => {
    const registrosGuardados = JSON.parse(localStorage.getItem("pacientes")) || [];
    setPacientes(registrosGuardados);
  }, []);

  // Eliminar paciente y actualizar el almacenamiento local
  const eliminarPaciente = (nombre) => {
    const nuevosPacientes = pacientes.filter(p => p.nombre !== nombre);
    setPacientes(nuevosPacientes);
    localStorage.setItem("pacientes", JSON.stringify(nuevosPacientes));
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded shadow overflow-auto">
      <h2 className="text-xl font-semibold mb-4 text-gray-700 dark:text-gray-200">Lista de Pacientes</h2>
      {pacientes.length === 0 ? (
        <p className="text-gray-500 text-center">No hay registros disponibles.</p>
      ) : (
        <table className="w-full text-left">
          <thead className="bg-gray-100 dark:bg-gray-700">
            <tr>
              <th className="p-2">Nombre</th>
              <th className="p-2">Edad</th>
              <th className="p-2">Propietario</th>
              <th className="p-2">Síntomas</th>
              <th className="p-2">Resultado IA</th>
              <th className="p-2 text-center">Acción</th>
            </tr>
          </thead>
          <tbody>
            {pacientes.map((p, idx) => (
              <tr key={idx} className="border-b border-gray-300 dark:border-gray-700">
                <td className="p-2">{p.nombre}</td>
                <td className="p-2">{p.edad}</td>
                <td className="p-2">{p.propietario}</td>
                <td className="p-2">
                  {Object.entries(p.sintomas || {}).map(([k, v]) =>
                    v ? <span key={k} className="mr-2 text-sm bg-blue-100 dark:bg-blue-800 px-2 py-1 rounded">{k}</span> : null
                  )}
                </td>
                <td className="p-2">{p.resultado || "Pendiente"}</td>
                <td className="p-2 text-center">
                  <button
                    onClick={() => eliminarPaciente(p.nombre)}
                    className="text-red-500 hover:text-red-700"
                    title="Eliminar paciente"
                  >
                    <Trash2 size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default PatientTable;
