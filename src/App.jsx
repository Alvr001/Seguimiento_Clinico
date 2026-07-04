import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { useState } from "react";

import Login from "./pages/Login";
import DashboardVet from "./pages/DashboardVet";
import DashboardOwner from "./pages/DashboardOwner";

function App() {
  const [vetHistory, setVetHistory] = useState([]); // Historial global veterinario

  return (
    <Router>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route
          path="/dashboard-vet"
          element={<DashboardVet pacientes={vetHistory} />}
        />
        <Route
          path="/dashboard-owner"
          element={
            <DashboardOwner
              addToVetHistory={(entry) =>
                setVetHistory((prev) => [...prev, entry])
              }
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
