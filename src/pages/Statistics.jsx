import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

// Datos de ejemplo
const data = [
  { fecha: "01/10", knn: 1, ann: 0 },
  { fecha: "05/10", knn: 2, ann: 1 },
  { fecha: "10/10", knn: 3, ann: 2 },
  { fecha: "15/10", knn: 4, ann: 2 },
  { fecha: "20/10", knn: 5, ann: 4 },
];

function Statistics() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Estadísticas</h1>

      <div className="bg-white dark:bg-gray-800 p-6 rounded shadow">
        <h2 className="text-lg font-semibold text-gray-700 dark:text-gray-200 mb-4">Evolución KNN / ANN</h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ccc" />
            <XAxis dataKey="fecha" stroke="#8884d8" />
            <YAxis stroke="#8884d8" />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="knn" stroke="#8884d8" activeDot={{ r: 8 }} />
            <Line type="monotone" dataKey="ann" stroke="#82ca9d" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default Statistics;
