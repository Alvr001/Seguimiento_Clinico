import React from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

function EvolutionChart({ data }) {
  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded shadow">
      <h2 className="font-bold mb-4">Evolución de síntomas</h2>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="fecha" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="fiebre" stroke="#FF0000" />
          <Line type="monotone" dataKey="vomito" stroke="#00FF00" />
          <Line type="monotone" dataKey="diarrea" stroke="#0000FF" />
          <Line type="monotone" dataKey="letargo" stroke="#FFA500" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default EvolutionChart;
