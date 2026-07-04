// src/pages/DashboardOwner.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Papa from "papaparse";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
} from "recharts";
// Firebase config - tu archivo está en src/firebaseConfig.js
import { db, auth } from "../firebaseConfig";
import {
  collection,
  doc,
  setDoc,
  getDocs,
  query,
  where,
  getDoc,
  addDoc,
  updateDoc,
  orderBy,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

/*
  DashboardOwner.jsx — Versión actualizada para:
  - Guardar datos del perro UNA VEZ en owners/{uid}.perro
  - Guardar registros diarios en owners/{uid}/registros/{autoId or fecha}
  - No pedir nombre/edad/raza cada vez; si ya están, se muestran arriba
  - Mantiene KNN, ANN, combined, PDF, charts, modal, validaciones
  - Promedio de síntomas en radar (solicitado)
*/

// Pesos base clínicos: la diarrea (especialmente hemorrágica) y el vómito son el signo
// más específico de parvovirosis; letargo/apatía e inapetencia también son muy relevantes;
// la fiebre es menos específica (en casos graves puede haber hipotermia en vez de fiebre);
// "Seco" (mucosas secas / deshidratación) es un indicador de gravedad, no de diagnóstico en sí.
const DEFAULT_WEIGHTS = {
  Diarrea: 2.6,
  Vomito: 2.4,
  Letargo: 1.8,
  Apatia: 1.6,
  Inapetito: 1.5,
  Seco: 1.3,
  Fiebre: 1.0,
};

export default function DashboardOwner({ addToVetHistory, logout: parentLogout }) {
  const navigate = useNavigate();

  // ---- Usuario / dueño ----
  const [user, setUser] = useState(() => {
    try {
      // intenta leer user del localStorage si existe (mantener compatibilidad)
      const u = JSON.parse(localStorage.getItem("user"));
      return u || null;
    } catch {
      return null;
    }
  });

  // ---- Perro (datos básicos, se guardan una vez en owners/{uid}.perro) ----
  const [perro, setPerro] = useState(null);
  const [perroLoading, setPerroLoading] = useState(true);
  const [perroRegistering, setPerroRegistering] = useState(false); // true cuando se está guardando

  // formulario para crear perro (si no existe)
  const [dogNameInput, setDogNameInput] = useState("");
  const [ageInput, setAgeInput] = useState("");
  const [breedInput, setBreedInput] = useState("No Raza");

  // ---- Formulario de evaluación (síntomas / fecha) ----
  const [date, setDate] = useState("");
  const [sintomas, setSintomas] = useState({
    Fiebre: "",
    Vomito: "",
    Diarrea: "",
    Letargo: "",
    Seco: "",
    Apatia: "",
    Inapetito: "",
  });

  // ---- Datos ----
  const [pacientes, setPacientes] = useState([]); // registros del dueño (subcolección registros)
  const [trainingData, setTrainingData] = useState([]); // dataset optional
  const [disabledDates, setDisabledDates] = useState(new Set());
  const printableRef = useRef(null);

  // UI
  const [previewOpen, setPreviewOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsRecord, setDetailsRecord] = useState(null);

  // carga CSV si existe en /public/entrenamiento.csv
  useEffect(() => {
    fetch("/entrenamiento.csv")
      .then((r) => {
        if (!r.ok) throw new Error("No CSV");
        return r.text();
      })
      .then((text) => {
        Papa.parse(text, {
          header: true,
          skipEmptyLines: true,
          complete: (res) => {
            const rows = res.data.map((row) => {
              const toInt = (v) => {
                if (v === undefined || v === null || v === "") return 0;
                const n = parseInt(v, 10);
                if (!isNaN(n)) return n;
                if (typeof v === "string" && v.toLowerCase().includes("pos")) return 1;
                return 0;
              };
              return {
                nombre: row.nombre || row.Name || "Desconocido",
                edad: toInt(row.edad || row.Age),
                raza: row.raza || row.Raza || "No Raza",
                fecha: row.fecha || row.Fecha || "",
                sintomas: {
                  Fiebre: toInt(row.Fiebre || row.Fever),
                  Vomito: toInt(row.Vomito || row.Vomito),
                  Diarrea: toInt(row.Diarrea || row.Diarrea),
                  Letargo: toInt(row.Letargo || row.Letargo),
                  Seco: toInt(row.Seco || row.Seco),
                  Apatia: toInt(row.Apatia || row["Apatía"] || row.apatía),
                  Inapetito: toInt(row.Inapetito || row.Inapetito || row.Inapetito),
                },
                resultado: (row.resultado || row.Resultado || "").toString(),
              };
            });
            setTrainingData(rows);
          },
          error: () => setTrainingData([]),
        });
      })
      .catch(() => setTrainingData([]));
  }, []);

  // actualizar fechas bloqueadas
  useEffect(() => {
    setDisabledDates(new Set(pacientes.map((p) => p.fecha)));
  }, [pacientes]);

  // keys
  const sintomaKeys = ["Fiebre", "Vomito", "Diarrea", "Letargo", "Seco", "Apatia", "Inapetito"];

  // convertir sintomas a array 0/1
  const sintomasToArray = (sObj) =>
    sintomaKeys.map((k) => {
      const v = sObj?.[k];
      if (v === true) return 1;
      if (v === false) return 0;
      if (v === "" || v === undefined || v === null) return 0;
      const n = Number(v);
      return Number.isFinite(n) ? (n === 0 ? 0 : 1) : 0;
    });

  // calcular pesos a partir del dataset si existe
  const symptomWeights = useMemo(() => {
    if (!trainingData || trainingData.length === 0) return DEFAULT_WEIGHTS;
    const counts = {};
    let posCount = 0,
      negCount = 0;
    sintomaKeys.forEach((k) => (counts[k] = { pos: 0, neg: 0 }));
    trainingData.forEach((r) => {
      const res = (r.resultado || "").toString().toLowerCase();
      const positive = res.includes("pos") || res === "1" || res === "true";
      if (positive) posCount++;
      else negCount++;
      sintomaKeys.forEach((k) => {
        if ((r.sintomas && Number(r.sintomas[k]) === 1)) {
          if (positive) counts[k].pos++;
          else counts[k].neg++;
        }
      });
    });
    const weights = {};
    sintomaKeys.forEach((k) => {
      const pPos = posCount ? counts[k].pos / posCount : 0;
      const pNeg = negCount ? counts[k].neg / negCount : 0;
      const diff = pPos - pNeg;
      const w = Math.max(0.5, Math.abs(diff) * 6 + 0.8);
      weights[k] = w;
    });
    return weights;
  }, [trainingData]);

  // KNN mejorado
  function knnRisk(sObj, k = 5) {
    if (!trainingData || trainingData.length === 0) {
      const sum = sintomasToArray(sObj).reduce((a, b) => a + b, 0);
      return Math.round(Math.min(100, (sum / sintomaKeys.length) * 100));
    }
    const target = sintomasToArray(sObj);
    const dists = trainingData.map((r) => {
      const arr = sintomasToArray(r.sintomas || {});
      let sumSq = 0;
      for (let i = 0; i < arr.length; i++) {
        const w = symptomWeights[sintomaKeys[i]] || 1;
        const diff = (target[i] - arr[i]) * w;
        sumSq += diff * diff;
      }
      return {
        dist: Math.sqrt(sumSq),
        positive:
          (r.resultado || "").toString().toLowerCase().includes("pos") || String(r.resultado) === "1",
      };
    });
    dists.sort((a, b) => a.dist - b.dist);
    const sel = dists.slice(0, Math.min(k, dists.length));
    if (sel.length === 0) return 0;
    const positives = sel.filter((s) => s.positive).length;
    const posRatio = positives / sel.length;
    const avgDist = sel.reduce((a, b) => a + b.dist, 0) / sel.length;
    const maxFeature = sintomaKeys.length;
    const maxWeighted = sintomaKeys.reduce((acc, k) => acc + (symptomWeights[k] || 1), 0);
    const sim = Math.max(0, 1 - avgDist / (Math.sqrt(maxFeature) * maxWeighted));
    let knnPercent = Math.round((posRatio * 0.75 + sim * 0.25) * 100);
    knnPercent = Math.max(0, Math.min(100, knnPercent));
    return knnPercent;
  }

  // Factor de edad: los cachorros (menos de 1 año, sobre todo menos de 6 meses) son el
  // grupo de mayor riesgo real de parvovirosis, en especial si no completaron vacunas.
  function ageFactor(edad) {
    const e = Number(edad);
    if (!Number.isFinite(e)) return 1;
    if (e < 0.5) return 1.25;
    if (e < 1) return 1.15;
    if (e < 2) return 1.05;
    return 1;
  }

  // ANN proxy (suma ponderada + sigmoid), recalibrado tras rebalancear el dataset
  function annRisk(sObj, edad) {
    const arr = sintomasToArray(sObj);
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
      sum += arr[i] * (symptomWeights[sintomaKeys[i]] || 1);
    }
    const maxPossible = sintomaKeys.reduce((acc, k) => acc + (symptomWeights[k] || 1), 0);
    const normalized = maxPossible ? sum / maxPossible : 0;
    // Centro del sigmoide en ~0.32: con la tríada clásica (diarrea+vómito+letargo) ya se
    // supera el umbral, en vez del 0.3 arbitrario anterior calculado sobre pesos viejos.
    let percent = Math.round((1 / (1 + Math.exp(-7 * (normalized - 0.32)))) * 100);
    percent = Math.round(percent * ageFactor(edad));
    return Math.min(100, Math.max(0, percent));
  }

  function combinedRisk(sObj, edad) {
    const k = knnRisk(sObj);
    const a = annRisk(sObj, edad);
    return Math.round(Math.min(100, k * 0.45 + a * 0.55));
  }

  // ---- Handlers ----
  const handleSintomaChange = (e) => {
    const { name, value } = e.target;
    setSintomas((p) => ({ ...p, [name]: value === "" ? "" : Number(value) }));
  };

  const handleEdadInput = (e) => {
    const raw = e.target.value;
    if (raw === "") {
      setAgeInput("");
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    const clamped = Math.max(0, Math.min(25, Math.floor(n)));
    setAgeInput(clamped);
  };

  const handleDateChange = (e) => {
    const v = e.target.value;
    if (disabledDates.has(v)) {
      alert("Ya registraste esa fecha para este perro. Elige otra fecha.");
      setDate("");
      return;
    }
    setDate(v);
  };

  // Crear/guardar datos del perro UNA VEZ en owners/{uid}.perro
  const handleSavePerro = async () => {
    if (!user?.uid) {
      alert("Usuario no detectado. Vuelve a iniciar sesión.");
      return;
    }
    if (!dogNameInput || dogNameInput.trim() === "") {
      alert("Ingrese el nombre del perro.");
      return;
    }
    const ageNum = Number(ageInput);
    if (!Number.isFinite(ageNum) || ageNum < 0) {
      alert("Ingrese una edad válida (0 o mayor).");
      return;
    }
    setPerroRegistering(true);
    try {
      const ownerRef = doc(db, "owners", user.uid);
      // intentar obtener el documento (si no existe, setDoc lo creará)
      const ownerSnap = await getDoc(ownerRef);
      const perroObj = {
        nombre: dogNameInput.trim(),
        edad: ageNum,
        raza: breedInput,
        registradoEn: new Date().toISOString(),
      };
      if (ownerSnap.exists()) {
        // actualizar solo el campo 'perro'
        await updateDoc(ownerRef, { perro: perroObj });
      } else {
        await setDoc(ownerRef, {
          name: user.name || user.displayName || "Propietario",
          email: user.email || "",
          uid: user.uid,
          type: "owner",
          perro: perroObj,
        });
      }
      setPerro(perroObj);
      // limpiar inputs (aunque ocultaremos formulario)
      setDogNameInput("");
      setAgeInput("");
      setBreedInput("No Raza");
    } catch (err) {
      console.error("Error guardando datos del perro:", err);
      alert("Ocurrió un error guardando los datos del perro.");
    } finally {
      setPerroRegistering(false);
      // recargar registros
      await fetchRegistros();
    }
  };

  // Añadir nuevo registro clínico en subcolección owners/{uid}/registros
  const handleAdd = async () => {
    // Si no hay perro registrado aún, pedimos que lo registre primero
    if (!perro) {
      alert("Primero registra los datos del perro (nombre, edad, raza).");
      return;
    }

    if (!date) {
      alert("Seleccione una fecha.");
      return;
    }

    // validar duplicado local y en Firestore
    if (pacientes.some((p) => p.fecha === date)) {
      alert("Ya registraste los síntomas para esa fecha.");
      return;
    }

    const normalizedSymptoms = {};
    sintomaKeys.forEach((k) => {
      normalizedSymptoms[k] = sintomas[k] === "" ? 0 : Number(sintomas[k]);
    });

    const knn = knnRisk(normalizedSymptoms);
    const ann = annRisk(normalizedSymptoms, perro?.edad);
    const combined = combinedRisk(normalizedSymptoms, perro?.edad);

    const newEntry = {
      nombre: perro.nombre,
      edad: perro.edad,
      raza: perro.raza,
      fecha: date,
      sintomas: normalizedSymptoms,
      knn,
      ann,
      combined,
      createdAt: new Date().toISOString(),
    };

    // guardar en subcolección registros
    try {
      const registrosCol = collection(db, "owners", user.uid, "registros");
      // opcional: usar fecha como id para garantizar unicidad por fecha
      const docRef = doc(registrosCol, date); // id = fecha (YYYY-MM-DD)
      // comprobar si ya existe
      const existsSnap = await getDoc(docRef);
      if (existsSnap.exists()) {
        alert("Ya existe un registro para esa fecha en Firestore.");
        return;
      }
      await setDoc(docRef, newEntry);
      // actualizar UI localmente
      setPacientes((p) => [...p, newEntry]);
      if (addToVetHistory) addToVetHistory(newEntry);
      setDisabledDates((s) => new Set([...Array.from(s), date]));
      setSintomas({
        Fiebre: "",
        Vomito: "",
        Diarrea: "",
        Letargo: "",
        Seco: "",
        Apatia: "",
        Inapetito: "",
      });
      setDate("");
    } catch (err) {
      console.error("Error guardando registro en Firestore:", err);
      alert("Ocurrió un error al guardar el registro.");
    }
  };

  // ---- Helpers visuales ----
  const levelLabelShort = (v) => {
    const n = Number(v || 0);
    if (n >= 71) return { text: "Alto riesgo", color: "text-red-600", emoji: "🔴" };
    if (n >= 31) return { text: "Riesgo moderado", color: "text-yellow-600", emoji: "🟡" };
    return { text: "Bajo riesgo", color: "text-green-600", emoji: "🟢" };
  };

  // ---- PDF generation (captures printableRef only) ----
  const generatePDF = async () => {
    if (!printableRef.current) {
      alert("Contenido imprimible no encontrado.");
      return;
    }
    try {
      const node = printableRef.current;
      const prevBg = node.style.backgroundColor;
      node.style.backgroundColor = "#ffffff";

      const canvas = await html2canvas(node, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
      pdf.setFontSize(9);
      pdf.text(
        "Nota: Este informe es orientativo y no sustituye una consulta veterinaria profesional.",
        10,
        pdf.internal.pageSize.getHeight() - 10
      );
      pdf.save(`${perro?.nombre || "informe"}_${new Date().toISOString().slice(0, 10)}.pdf`);
      node.style.backgroundColor = prevBg;
    } catch (err) {
      console.error("Error generando PDF:", err);
      alert("Ocurrió un error al generar el PDF.");
    }
  };

  // ---- chart data ----
  const chartData = pacientes
    .slice()
    .sort((a, b) => (a.fecha > b.fecha ? 1 : -1))
    .map((p) => ({ fecha: p.fecha, knn: p.knn, ann: p.ann, combinado: p.combined }));

  // ---- radar data (promedios) ----
  const radarData = useMemo(() => {
    if (!pacientes.length) return sintomaKeys.map((k) => ({ subject: k, A: 0 }));
    const sums = {};
    sintomaKeys.forEach((k) => (sums[k] = 0));
    pacientes.forEach((p) => {
      sintomaKeys.forEach((k) => (sums[k] += Number(p.sintomas[k] || 0)));
    });
    return sintomaKeys.map((k) => ({ subject: k, A: Number((sums[k] / pacientes.length).toFixed(2)) }));
  }, [pacientes]);

  // ---- open details modal ----
  const openDetails = (record) => {
    setDetailsRecord(record);
    setDetailsOpen(true);
  };

  // doLogout: usa navigate y llama al logout del padre si existe
  const doLogout = () => {
    if (parentLogout) parentLogout();
    localStorage.removeItem("user");
    navigate("/login");
  };

  // ---- Firestore interactions: cargar perro y registros ----
  const fetchPerroAndRegistros = async (u) => {
    if (!u?.uid) {
      setPerroLoading(false);
      return;
    }
    try {
      const ownerRef = doc(db, "owners", u.uid);
      const ownerSnap = await getDoc(ownerRef);
      if (ownerSnap.exists()) {
        const data = ownerSnap.data();
        if (data.perro) {
          setPerro(data.perro);
        } else {
          setPerro(null);
        }
      } else {
        setPerro(null);
      }

      // cargar registros (subcolección)
      await fetchRegistros(u);
    } catch (err) {
      console.error("Error cargando perro/registros:", err);
    } finally {
      setPerroLoading(false);
    }
  };

  const fetchRegistros = async (uParam) => {
    try {
      const u = uParam || user;
      if (!u?.uid) {
        setPacientes([]);
        return;
      }
      const registrosCol = collection(db, "owners", u.uid, "registros");
      const q = query(registrosCol, orderBy("fecha", "asc"));
      const snapshot = await getDocs(q);
      const entries = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setPacientes(entries);
    } catch (err) {
      console.error("Error cargando registros:", err);
    }
  };

  // onAuthStateChanged para asegurar user actual (si no viene por props)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) {
        // construir objeto user compatible con lo que ya tenías en localStorage
        const local = JSON.parse(localStorage.getItem("user") || "null");
        const userObj = {
          uid: u.uid,
          email: u.email,
          name: local?.name || u.displayName || "Propietario",
        };
        setUser(userObj);
        localStorage.setItem("user", JSON.stringify(userObj));
        fetchPerroAndRegistros(userObj);
      } else {
        setUser(null);
        setPerro(null);
        setPacientes([]);
        localStorage.removeItem("user");
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // si ya existía user en localStorage en la primera carga, intentar cargar datos
  useEffect(() => {
    if (user && !perroLoading) return;
    if (user) {
      fetchPerroAndRegistros(user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // derivadas
  const lastEntry = pacientes.length ? pacientes[pacientes.length - 1] : null;
  const lastRisk = lastEntry ? lastEntry.combined : 0;
  const clinicalText = (() => {
    if (!lastEntry) return "Sin registros aún. Ingrese el primer control para obtener evaluación clínica.";
    if (lastRisk >= 71) return `Riesgo alto (${lastRisk}%). Se recomienda contacto veterinario urgente.`;
    if (lastRisk >= 31) return `Riesgo moderado (${lastRisk}%). Considerar consulta veterinaria si persisten los síntomas.`;
    return `Riesgo bajo (${lastRisk}%). Monitorear y mantener observación.`;
  })();

  // ---- render ----
  return (
    <div className="flex h-screen">
      {/* Sidebar */}
      <aside className="w-72 bg-white dark:bg-gray-900 border-r p-4 flex flex-col">
        <h2 className="text-2xl font-bold text-blue-600 mb-6">
            🐾ParvoTracker
          </h2>

        <div className="mb-4 text-sm text-gray-700 dark:text-gray-300">
          <div>Usuario: <strong>{user?.name || "Propietario"}</strong></div>
          <div>Mascota: <strong>{perro?.nombre || "—"}</strong></div>
          {perro && <div className="text-xs text-gray-500 mt-1">{perro.nombre} · {perro.edad} años · {perro.raza}</div>}
        </div>

        <button onClick={doLogout} className="mb-2 w-full bg-red-600 hover:bg-red-700 text-white py-2 rounded">Cerrar sesión</button>

        <button onClick={() => setPreviewOpen(true)} className="mb-2 w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded">🔍 Vista previa</button>

        <button onClick={generatePDF} className="mb-4 w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded">📄 Descargar informe</button>

        <div className="text-xs text-gray-500 mt-4">
          <strong>Nota:</strong> Evaluación orientativa. Consulte a su veterinario.
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 p-6 overflow-auto bg-gray-50 dark:bg-gray-800">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Si no hay perro registrado, mostrar formulario para crearlo */}
          {!perro && (
            <section className="bg-white dark:bg-gray-900 p-6 rounded shadow">
              <h3 className="text-lg font-semibold mb-4">Registrar datos del perro (una sola vez)</h3>
              <div className="grid md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm mb-1">Nombre del perro</label>
                  <input value={dogNameInput} onChange={(e) => setDogNameInput(e.target.value)} className="w-full p-2 border rounded bg-white dark:bg-gray-800" placeholder="Ej. Draco" />
                </div>

                <div>
                  <label className="block text-sm mb-1">Edad</label>
                  <input type="number" min="0" value={ageInput} onChange={handleEdadInput} className="w-full p-2 border rounded bg-white dark:bg-gray-800" placeholder="Ej. 8" />
                </div>

                <div>
                  <label className="block text-sm mb-1">Raza</label>
                  <select value={breedInput} onChange={(e) => setBreedInput(e.target.value)} className="w-full p-2 border rounded bg-white dark:bg-gray-800">
                    <option>No Raza</option>
                    <option>Labrador Retriever</option>
                    <option>Golden Retriever</option>
                    <option>Beagle</option>
                    <option>Otro</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <button onClick={handleSavePerro} disabled={perroRegistering} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded">
                  {perroRegistering ? "Guardando..." : "Guardar datos del perro"}
                </button>
                <button onClick={() => { setDogNameInput(""); setAgeInput(""); setBreedInput("No Raza"); }} className="bg-gray-200 dark:bg-gray-700 px-3 py-2 rounded">Limpiar</button>
              </div>

            </section>
          )}

          {/* Formulario de evaluación (síntomas, fecha). Siempre visible, pero requiere perro para guardar */}
          <section className="bg-white dark:bg-gray-900 p-6 rounded shadow">
            <h3 className="text-lg font-semibold mb-4">Registrar evaluación</h3>

            <div className="grid md:grid-cols-4 gap-4">
              {/* Si el perro existe, mostramos sus datos en modo lectura */}
              {perro ? (
                <div className="col-span-1 p-3 border rounded bg-gray-50 dark:bg-gray-800">
                  <div className="text-sm text-gray-500">Mascota registrada</div>
                  <div className="font-semibold">{perro.nombre}</div>
                  <div className="text-sm">{perro.edad} años • {perro.raza}</div>
                </div>
              ) : (
                <div className="col-span-1 p-3 border rounded bg-gray-50 dark:bg-gray-800">
                  <div className="text-sm text-red-600">Registra los datos del perro arriba</div>
                </div>
              )}

              <div>
                <label className="block text-sm mb-1">Fecha</label>
                <input type="date" value={date} onChange={handleDateChange} className="w-full p-2 border rounded bg-white dark:bg-gray-800" />
                {date && disabledDates.has(date) && <p className="text-xs text-red-600 mt-1">Esa fecha ya fue registrada.</p>}
              </div>

              <div className="col-span-2 text-sm text-gray-500 p-2">
                {!perro && <div className="text-xs text-red-600">No puedes guardar la evaluación hasta registrar los datos del perro.</div>}
                <div className="text-xs">La fecha identifica el registro (un registro por fecha).</div>
              </div>
            </div>

            <div className="grid md:grid-cols-4 gap-4 mt-4">
              {sintomaKeys.map((k) => (
                <div key={k}>
                  <label className="block text-sm mb-1 capitalize">{k.replace(/([A-Z])/g, " $1")}</label>
                  <select name={k} value={sintomas[k]} onChange={handleSintomaChange} className="w-full p-2 border rounded bg-white dark:bg-gray-800">
                    <option value="">{/* vacío intencional */}</option>
                    <option value={1}>Sí</option>
                    <option value={0}>No</option>
                  </select>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-4">
              <button onClick={handleAdd} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded">Registrar evaluación</button>
              <button onClick={() => {
                setSintomas({ Fiebre: "", Vomito: "", Diarrea: "", Letargo: "", Seco: "", Apatia: "", Inapetito: "" });
                setDate("");
              }} className="bg-gray-200 dark:bg-gray-700 px-3 py-2 rounded">Limpiar</button>
              <div className="text-sm text-gray-500">Solo 1 registro por fecha por mascota.</div>
            </div>
          </section>

          {/* Printable area: KPIs, charts, table */}
          <section ref={printableRef} className="bg-white dark:bg-gray-900 p-6 rounded shadow space-y-6">
            {/* Header / KPIs */}
            <div className="grid md:grid-cols-4 gap-4">
              <div className="col-span-2 p-4 bg-white dark:bg-gray-800 rounded shadow">
                <h4 className="font-semibold">Estado clínico (último registro)</h4>
                <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{clinicalText}</p>
                <p className="mt-2 text-xs text-gray-500">Evaluación automática basada en historial y dataset de entrenamiento.</p>
              </div>

              <div className="p-4 bg-white dark:bg-gray-800 rounded shadow">
                <div className="text-sm text-gray-500">Registros totales</div>
                <div className="text-2xl font-bold">{pacientes.length}</div>
              </div>

              <div className="p-4 bg-white dark:bg-gray-800 rounded shadow">
                <div className="text-sm text-gray-500">Riesgo promedio (%)</div>
                <div className="text-2xl font-bold">{pacientes.length === 0 ? 0 : Math.round(pacientes.reduce((s,p)=>s+(p.combined||0),0)/pacientes.length)}</div>
              </div>
            </div>

            {/* Charts area */}
            <div className="grid md:grid-cols-3 gap-4">
              <div className="col-span-2 p-4 bg-white dark:bg-gray-800 rounded shadow">
                <h5 className="font-semibold mb-2">Evolución del riesgo</h5>
                {chartData.length ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="fecha" />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="knn" stroke="#2563EB" name="KNN (%)" />
                      <Line type="monotone" dataKey="ann" stroke="#EF4444" name="ANN (%)" />
                      <Line type="monotone" dataKey="combinado" stroke="#10B981" name="Combinado (%)" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-sm text-gray-500 p-6">No hay datos para graficar.</div>
                )}
              </div>

              <div className="p-4 bg-white dark:bg-gray-800 rounded shadow">
                <h5 className="font-semibold mb-2">Perfil de síntomas (promedio)</h5>
                {radarData.length ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="subject" />
                      <Radar name="Promedio" dataKey="A" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.4} />
                    </RadarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-sm text-gray-500 p-6">No hay datos.</div>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="p-4 bg-white dark:bg-gray-800 rounded shadow">
              <h5 className="font-semibold mb-3">Historial clínico </h5>
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left border-b">
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Nombre</th>
                      <th className="px-3 py-2">Edad</th>
                      <th className="px-3 py-2">Riesgo KNN</th>
                      <th className="px-3 py-2">Riesgo ANN</th>
                      <th className="px-3 py-2">Nivel</th>
                      <th className="px-3 py-2">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pacientes.length === 0 && (
                      <tr><td colSpan={7} className="p-6 text-center text-gray-500">No hay registros aún.</td></tr>
                    )}
                    {pacientes.slice().sort((a,b)=> (a.fecha>b.fecha?-1:1)).map((p,i) => {
                      const lvl = levelLabelShort(p.combined);
                      return (
                        <tr key={`${p.nombre}-${p.fecha}-${i}`} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                          <td className="px-3 py-2">{p.fecha}</td>
                          <td className="px-3 py-2">{p.nombre}</td>
                          <td className="px-3 py-2">{Number.isFinite(p.edad) ? `${p.edad} años` : "—"}</td>
                          <td className="px-3 py-2">{p.knn}%</td>
                          <td className="px-3 py-2">{p.ann}%</td>
                          <td className="px-3 py-2"><span className={`${lvl.color} font-semibold`}>{lvl.text} {lvl.emoji}</span></td>
                          <td className="px-3 py-2">
                            <button onClick={()=>openDetails(p)} className="text-blue-600 hover:underline">🔍 Ver detalles</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="text-xs text-gray-600">
              <strong>Importante:</strong> Este informe es orientativo. No sustituye una consulta veterinaria.
            </div>
          </section>
        </div>
      </main>

      {/* Preview modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white dark:bg-gray-900 rounded shadow-lg w-full max-w-5xl max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">Vista previa del informe</h3>
              <div>
                <button onClick={()=>{setPreviewOpen(false)}} className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-700">Cerrar</button>
                <button onClick={generatePDF} className="ml-2 px-3 py-1 rounded bg-indigo-600 text-white">📄 Descargar PDF</button>
              </div>
            </div>

            <div className="p-4">
              {/* Render same printable content for preview (quick copy of main printable) */}
              <div className="space-y-4">
                <div className="grid md:grid-cols-4 gap-4">
                  <div className="col-span-2 p-4 bg-white dark:bg-gray-800 rounded shadow">
                    <h4 className="font-semibold">Estado clínico (último registro)</h4>
                    <p className="mt-2 text-sm">{clinicalText}</p>
                  </div>
                  <div className="p-4 bg-white dark:bg-gray-800 rounded shadow">
                    <div className="text-sm text-gray-500">Registros totales</div>
                    <div className="text-2xl font-bold">{pacientes.length}</div>
                  </div>
                  <div className="p-4 bg-white dark:bg-gray-800 rounded shadow">
                    <div className="text-sm text-gray-500">Riesgo promedio (%)</div>
                    <div className="text-2xl font-bold">{pacientes.length === 0 ? 0 : Math.round(pacientes.reduce((s,p)=>s+(p.combined||0),0)/pacientes.length)}</div>
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-800 p-4 rounded shadow">
                  <h5 className="font-semibold mb-2">Historial (resumen)</h5>
                  <div className="overflow-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="text-left border-b">
                          <th className="px-4 py-2">Fecha</th>
                          <th className="px-4 py-2">Nombre</th>
                          <th className="px-4 py-2">Edad</th>
                          <th className="px-4 py-2">Riesgo KNN</th>
                          <th className="px-4 py-2">Riesgo ANN</th>
                          <th className="px-4 py-2">Nivel</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pacientes.slice().sort((a,b)=> (a.fecha>b.fecha?-1:1)).map((p,i)=>{
                          const lvl = levelLabelShort(p.combined);
                          return (
                            <tr key={`pv-${i}`} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                              <td className="px-4 py-3">{p.fecha}</td>
                              <td className="px-4 py-3">{p.nombre}</td>
                              <td className="px-4 py-3">{p.edad} años</td>
                              <td className="px-4 py-3">{p.knn}%</td>
                              <td className="px-4 py-3">{p.ann}%</td>
                              <td className="px-4 py-3">{lvl.text} {lvl.emoji}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button onClick={()=>{setPreviewOpen(false)}} className="px-3 py-2 rounded bg-gray-200">Cerrar</button>
                  <button onClick={generatePDF} className="px-3 py-2 rounded bg-indigo-600 text-white">📄 Descargar PDF</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Details modal */}
      {detailsOpen && detailsRecord && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50">
          <div className="bg-white dark:bg-gray-900 rounded shadow-lg w-full max-w-2xl max-h-[80vh] overflow-auto p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-lg font-semibold">Detalles clínicos — {detailsRecord.nombre}</h4>
              <button onClick={() => setDetailsOpen(false)} className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded">Cerrar</button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-3 bg-white dark:bg-gray-800 rounded shadow">
                <div className="text-sm"><strong>Fecha:</strong> {detailsRecord.fecha}</div>
                <div className="text-sm"><strong>Edad:</strong> {detailsRecord.edad} años</div>
                <div className="text-sm"><strong>Raza:</strong> {detailsRecord.raza}</div>
                <div className="text-sm mt-2"><strong>Riesgo KNN:</strong> {detailsRecord.knn}%</div>
                <div className="text-sm"><strong>Riesgo ANN:</strong> {detailsRecord.ann}%</div>
                <div className="text-sm"><strong>Riesgo combinado:</strong> {detailsRecord.combined}%</div>
              </div>

              <div className="p-3 bg-white dark:bg-gray-800 rounded shadow">
                <h5 className="font-semibold mb-2">Síntomas reportados</h5>
                <ul className="list-disc pl-5">
                  {sintomaKeys.map((k) => (
                    <li key={k}>
                      <strong>{k.replace(/([A-Z])/g, " $1")}: </strong> {detailsRecord.sintomas[k] ? "Sí" : "No"}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 text-xs text-gray-500">
                  Esta evaluación es orientativa. Para un diagnóstico definitivo consulte a un veterinario.
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
