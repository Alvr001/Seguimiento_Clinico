// src/pages/DashboardVeterinario.jsx
import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  User,
  ClipboardList,
  CalendarDays,
  BarChart2,
  Settings,
  LogOut,
  Search,
  PlusCircle,
  Stethoscope,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db, auth } from "../firebaseConfig";
import {
  collection,
  doc,
  getDocs,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  PolarRadiusAxis,
} from "recharts";

// DashboardVeterinario: se conecta con los datos del owner (pacientes, historial, agenda, reportes)
export default function DashboardVeterinario() {
  const [seccion, setSeccion] = useState("pacientes");
  const [pacientes, setPacientes] = useState([]); // lista de owners con perro + registros
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null); // paciente seleccionado (owner + perro)
  const [appointments, setAppointments] = useState([]);
  const [formApptDate, setFormApptDate] = useState("");
  const [formApptNote, setFormApptNote] = useState("");
  const mountedRef = useRef(false);

  // -> Escuchar owners en tiempo real y cargar sus registros
  useEffect(() => {
    mountedRef.current = true;
    const ownersCol = collection(db, "owners");
    const unsub = onSnapshot(ownersCol, async (snap) => {
      // iteramos cada owner y cargamos subcolección de registros
      const arr = [];
      // usar Promise.all para paralelizar getDocs
      await Promise.all(
        snap.docs.map(async (ownerDoc) => {
          const data = ownerDoc.data();
          const ownerId = ownerDoc.id;
          // leer registros (orden por fecha asc para evolución)
          const registrosCol = collection(db, "owners", ownerId, "registros");
          const q = query(registrosCol, orderBy("fecha", "asc"));
          const registrosSnap = await getDocs(q);
          const registros = registrosSnap.docs.map((d) => d.data());
          arr.push({
            ownerId,
            ownerName: data.name || data.ownerName || "Propietario",
            ownerEmail: data.email || "",
            perro: data.perro || null,
            registros,
          });
        })
      );
      if (mountedRef.current) {
        // filtramos solo owners que tienen 'perro' registrado
        setPacientes(arr.filter((p) => p.perro && p.perro.nombre));
        // si no hay seleccionado, dejamos el primero (mejor experiencia)
        if (!selected && arr.length) {
          const first = arr.find((p) => p.perro && p.perro.nombre);
          if (first) setSelected(first);
        }
      }
    });

    return () => {
      mountedRef.current = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -> Escuchar appointments (global) en tiempo real
  useEffect(() => {
    const col = collection(db, "appointments");
    const q = query(col, orderBy("date", "asc"));
    const unsub = onSnapshot(q, (snap) => {
      const arr = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setAppointments(arr);
    });
    return () => unsub();
  }, []);

  // Filtrar lista por búsqueda
  const pacientesFiltrados = useMemo(() => {
    if (!search.trim()) return pacientes;
    const s = search.toLowerCase();
    return pacientes.filter(
      (p) =>
        p.perro?.nombre?.toLowerCase().includes(s) ||
        p.ownerName?.toLowerCase().includes(s) ||
        p.ownerEmail?.toLowerCase().includes(s)
    );
  }, [pacientes, search]);

  // KPIs calculados para paciente seleccionado
  const selectedStats = useMemo(() => {
    if (!selected) return null;
    const registros = selected.registros || [];
    const total = registros.length;
    const last = total ? registros[registros.length - 1] : null;
    const riesgoPromedio =
      total === 0 ? 0 : Math.round(registros.reduce((a, r) => a + (r.combined ?? r.combinado ?? r.riesgo ?? 0), 0) / total);
    return { total, last, riesgoPromedio };
  }, [selected]);

  // Datos para linea (evolución) desde registros
  const lineData = useMemo(() => {
    if (!selected) return [];
    return (selected.registros || []).map((r) => ({
      fecha: r.fecha,
      KNN: r.knn ?? r.KNN ?? r.knnPercent ?? 0,
      ANN: r.ann ?? r.ANN ?? r.annPercent ?? 0,
      Combinado: r.combined ?? r.combinado ?? r.riesgo ?? 0,
    }));
  }, [selected]);

  // Radar: promedio de sintomas (0..1) transformado a 0..100 para mejor visual
  const radarData = useMemo(() => {
    if (!selected) return [];
    const registros = selected.registros || [];
    const keys = ["Fiebre", "Vomito", "Diarrea", "Letargo", "Seco", "Apatia", "Inapetito"];
    if (registros.length === 0) {
      return keys.map((k) => ({ subject: k, A: 0 }));
    }
    const sums = {};
    keys.forEach((k) => (sums[k] = 0));
    registros.forEach((r) => {
      const s = r.sintomas || r.symptoms || {};
      keys.forEach((k) => {
        // considerar varios formatos: 1/0, true/false, "si"/"no"
        const val = s[k] ?? s[k.toLowerCase()] ?? 0;
        let n = 0;
        if (val === true) n = 1;
        else if (val === false) n = 0;
        else if (typeof val === "string") {
          const v = val.toLowerCase();
          n = v === "si" || v === "sí" || v === "1" || v === "true" ? 1 : 0;
        } else if (typeof val === "number") {
          n = val === 0 ? 0 : 1;
        }
        sums[k] += n;
      });
    });
    return keys.map((k) => ({ subject: k, A: Number(((sums[k] / registros.length) * 100).toFixed(0)) }));
  }, [selected]);

  // Manejar seleccionar paciente (sidebar/lista)
  const selectPaciente = (p) => {
    setSelected(p);
    setSeccion("detalle"); // vamos a sección detalle
  };

  // Agendar cita para el paciente seleccionado
  const createAppointment = async () => {
    if (!selected) {
      alert("Selecciona primero un paciente.");
      return;
    }
    if (!formApptDate) {
      alert("Elige una fecha para la cita.");
      return;
    }
    try {
      await addDoc(collection(db, "appointments"), {
        ownerId: selected.ownerId,
        ownerName: selected.ownerName,
        ownerEmail: selected.ownerEmail,
        perroName: selected.perro?.nombre || "Sin nombre",
        date: formApptDate,
        note: formApptNote || "",
        status: "scheduled",
        createdAt: serverTimestamp(),
      });
      setFormApptDate("");
      setFormApptNote("");
      alert("Cita agendada correctamente.");
      setSeccion("agenda");
    } catch (err) {
      console.error("Error creando cita:", err);
      alert("Error al agendar la cita.");
    }
  };

  // Cerrar sesión
  const doLogout = async () => {
    try {
      await signOut(auth);
      window.location.href = "/";
    } catch (err) {
      console.error("logout:", err);
    }
  };

  return (
    <div className="flex h-screen bg-sky-50 text-gray-800">
      {/* Sidebar */}
      <aside className="w-72 bg-white/80 p-4 flex flex-col justify-between border-r border-sky-200">
        <div>
          <h1 className="text-2xl font-bold text-sky-700 mb-6">🐾ParvoTracker</h1>

          <div className="mb-3">
            <div className="text-sm text-gray-600">Buscar</div>
            <div className="mt-2">
              <div className="relative">
                <Search className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nombre perro / dueño / email"
                  className="pl-10 pr-3 py-2 w-full border rounded-lg"
                />
              </div>
            </div>
          </div>

          <nav className="space-y-2 mb-4">
            <SidebarButton label="Pacientes" active={seccion === "pacientes"} onClick={() => setSeccion("pacientes")} icon={<User size={18} />} />
            <SidebarButton label="Historial" active={seccion === "historial"} onClick={() => setSeccion("historial")} icon={<ClipboardList size={18} />} />
            <SidebarButton label="Agenda" active={seccion === "agenda"} onClick={() => setSeccion("agenda")} icon={<CalendarDays size={18} />} />
            <SidebarButton label="Reportes" active={seccion === "reportes"} onClick={() => setSeccion("reportes")} icon={<BarChart2 size={18} />} />
          </nav>

          <div className="text-xs text-gray-500">
            Nota: se muestran únicamente perros registrados por los usuarios.
          </div>
        </div>

        <div className="space-y-2">
          <Button onClick={doLogout} className="w-full bg-red-600 hover:bg-red-700"> <LogOut size={14} className="mr-2" /> Cerrar sesión</Button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 p-6 overflow-auto">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Pacientes: lista */}
          {seccion === "pacientes" && (
            <section>
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-semibold flex items-center"><Stethoscope className="mr-2 text-sky-600" /> Pacientes registrados</h2>
                <div className="text-sm text-gray-600">{pacientes.length} pacientes</div>
              </div>

              <div className="grid md:grid-cols-3 gap-4 mt-4">
                {pacientesFiltrados.length === 0 && (
                  <div className="p-6 bg-white rounded shadow text-center text-gray-500 col-span-3">No hay pacientes registrados aún.</div>
                )}
                {pacientesFiltrados.map((p) => {
                  // calcular último riesgo
                  const last = p.registros && p.registros.length ? p.registros[p.registros.length - 1] : null;
                  const riesgo = last ? (last.combined ?? last.combinado ?? last.riesgo ?? 0) : 0;
                  return (
                    <Card key={p.ownerId} className="hover:shadow-lg transition">
                      <CardHeader>
                        <CardTitle className="text-lg">{p.perro.nombre}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm"><strong>Dueño:</strong> {p.ownerName}</p>
                        <p className="text-sm"><strong>Email:</strong> {p.ownerEmail}</p>
                        <p className="text-sm"><strong>Edad:</strong> {p.perro.edad ?? "—"} años</p>
                        <p className="text-sm"><strong>Raza:</strong> {p.perro.raza ?? "—"}</p>
                        <div className="mt-2 flex gap-2">
                          <Button onClick={() => selectPaciente(p)} className="bg-sky-600 hover:bg-sky-700">Ver ficha</Button>
                          <Button onClick={() => { setSelected(p); setSeccion("agenda"); }} variant="ghost">Agendar</Button>
                        </div>
                        <div className="mt-3 text-sm">
                          Riesgo último: <span className={riesgo >= 71 ? "text-red-600 font-semibold" : riesgo >= 31 ? "text-yellow-600 font-semibold" : "text-green-600 font-semibold"}>{riesgo}%</span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}

          {/* Detalle de paciente seleccionado (cuando existe) */}
          {seccion === "detalle" && selected && (
            <section>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="col-span-2 space-y-4">
                  <div className="bg-white p-4 rounded shadow">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-xl font-semibold">{selected.perro.nombre}</h3>
                        <div className="text-sm text-gray-600">{selected.perro.edad ?? "—"} años • {selected.perro.raza ?? "—"}</div>
                        <div className="mt-2 text-sm">
                          Dueño: <strong>{selected.ownerName}</strong> — {selected.ownerEmail}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-gray-500">Registros totales</div>
                        <div className="text-2xl font-bold">{selectedStats?.total ?? 0}</div>
                        <div className="text-xs text-gray-400 mt-1">Riesgo promedio: <strong>{selectedStats?.riesgoPromedio ?? 0}%</strong></div>
                      </div>
                    </div>
                  </div>

                  {/* Evolución del riesgo - LineChart */}
                  <Card>
                    <CardHeader><CardTitle>Evolución del riesgo</CardTitle></CardHeader>
                    <CardContent className="h-64">
                      {lineData.length ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={lineData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="fecha" />
                            <YAxis domain={[0, 100]} />
                            <Tooltip />
                            <Legend />
                            <Line type="monotone" dataKey="KNN" stroke="#2563EB" name="KNN (%)" />
                            <Line type="monotone" dataKey="ANN" stroke="#EF4444" name="ANN (%)" />
                            <Line type="monotone" dataKey="Combinado" stroke="#10B981" name="Combinado (%)" strokeWidth={2} />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="p-6 text-sm text-gray-500">No hay datos de evolución.</div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Historial tabla */}
                  <Card>
                    <CardHeader><CardTitle>Historial clínico (detallado)</CardTitle></CardHeader>
                    <CardContent>
                      {selected.registros.length === 0 ? (
                        <div className="text-sm text-gray-500">No hay registros clínicos para este paciente.</div>
                      ) : (
                        <div className="overflow-auto">
                          <table className="min-w-full text-sm">
                            <thead>
                              <tr className="text-left border-b">
                                <th className="px-3 py-2">Fecha</th>
                                <th className="px-3 py-2">KNN</th>
                                <th className="px-3 py-2">ANN</th>
                                <th className="px-3 py-2">Combinado</th>
                                <th className="px-3 py-2">Nivel</th>
                                <th className="px-3 py-2">Acciones</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...selected.registros].slice().reverse().map((r, i) => {
                                const combined = r.combined ?? r.combinado ?? r.riesgo ?? 0;
                                const knn = r.knn ?? r.KNN ?? 0;
                                const ann = r.ann ?? r.ANN ?? 0;
                                const nivel = combined >= 71 ? "Alto riesgo 🔴" : combined >= 31 ? "Moderado 🟡" : "Bajo 🟢";
                                return (
                                  <tr key={`${r.fecha}-${i}`} className="hover:bg-gray-50">
                                    <td className="px-3 py-2">{r.fecha}</td>
                                    <td className="px-3 py-2">{knn}%</td>
                                    <td className="px-3 py-2">{ann}%</td>
                                    <td className="px-3 py-2">{combined}%</td>
                                    <td className="px-3 py-2">{nivel}</td>
                                    <td className="px-3 py-2">
                                      <button className="text-blue-600 hover:underline" onClick={() => {
                                        // Abrir modal o alert con detalles
                                        alert(`Detalles (${r.fecha}):\nDiagnóstico: ${r.diagnostico || "—"}\nTratamiento: ${r.tratamiento || "—"}`);
                                      }}>🔍 Ver detalles</button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Sidebar derecho dentro del detalle: radar + agenda rápida */}
                <aside className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>Perfil de síntomas (promedio)</CardTitle></CardHeader>
                    <CardContent className="h-56">
                      {radarData.length ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                            <PolarGrid />
                            <PolarAngleAxis dataKey="subject" />
                            <PolarRadiusAxis tick={false} axisLine={false} />
                            <Radar name="Promedio (%)" dataKey="A" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.4} />
                          </RadarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="text-sm text-gray-500">No hay datos de síntomas.</div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle>Agendar cita</CardTitle></CardHeader>
                    <CardContent>
                      <div className="mb-2">
                        <label className="block text-sm mb-1">Fecha</label>
                        <input type="date" value={formApptDate} onChange={(e) => setFormApptDate(e.target.value)} className="w-full p-2 border rounded" />
                      </div>
                      <div className="mb-2">
                        <label className="block text-sm mb-1">Nota (opcional)</label>
                        <input type="text" value={formApptNote} onChange={(e) => setFormApptNote(e.target.value)} placeholder="Motivo, observaciones..." className="w-full p-2 border rounded" />
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={createAppointment} className="bg-sky-600 hover:bg-sky-700 w-full">Agendar</Button>
                        <Button variant="ghost" onClick={() => { setFormApptDate(""); setFormApptNote(""); }}>Limpiar</Button>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle>Próximas citas</CardTitle></CardHeader>
                    <CardContent>
                      {appointments.filter(a => a.ownerId === selected.ownerId).length === 0 ? (
                        <div className="text-sm text-gray-500">No hay citas para este paciente.</div>
                      ) : (
                        <ul className="space-y-2">
                          {appointments.filter(a => a.ownerId === selected.ownerId).map((a) => (
                            <li key={a.id} className="border rounded p-2">
                              <div className="text-sm"><strong>{a.date}</strong></div>
                              <div className="text-xs text-gray-600">{a.note}</div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </aside>
              </div>
            </section>
          )}

          {/* Historial global (todos los registros) */}
          {seccion === "historial" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">📋 Historial clínico (global)</h2>
              <div className="grid gap-4">
                {pacientes.length === 0 && <div className="text-gray-500">No hay pacientes.</div>}
                {pacientes.map((p) => (
                  <Card key={p.ownerId}>
                    <CardHeader><CardTitle>{p.perro.nombre} — {p.ownerName}</CardTitle></CardHeader>
                    <CardContent>
                      {p.registros.length === 0 ? <div className="text-sm text-gray-500">Sin registros</div> : (
                        p.registros.slice().reverse().map((r, i) => (
                          <div key={i} className="border-t py-2">
                            <div className="text-sm"><strong>{r.fecha}</strong> — KNN: {r.knn ?? r.KNN ?? 0}% ANN: {r.ann ?? r.ANN ?? 0}% Combinado: {r.combined ?? r.combinado ?? r.riesgo ?? 0}%</div>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {/* Agenda */}
          {seccion === "agenda" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">📅 Agenda</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader><CardTitle>Próximas citas</CardTitle></CardHeader>
                  <CardContent>
                    {appointments.length === 0 ? (
                      <div className="text-sm text-gray-500">No hay citas agendadas.</div>
                    ) : (
                      <ul className="space-y-2">
                        {appointments.map((a) => (
                          <li key={a.id} className="border rounded p-2">
                            <div className="text-sm"><strong>{a.date}</strong> — {a.perroName}</div>
                            <div className="text-xs text-gray-600">{a.ownerName} • {a.note}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle>Agendar nueva cita (rápido)</CardTitle></CardHeader>
                  <CardContent>
                    <div className="mb-2">
                      <label className="block text-sm mb-1">Selecciona paciente</label>
                      <select className="w-full p-2 border rounded" onChange={(e) => {
                        const selId = e.target.value;
                        const p = pacientes.find(x => x.ownerId === selId);
                        if (p) {
                          setSelected(p);
                          setSeccion("detalle");
                        }
                      }}>
                        <option value="">— elegir —</option>
                        {pacientes.map(p => <option key={p.ownerId} value={p.ownerId}>{p.perro.nombre} — {p.ownerName}</option>)}
                      </select>
                    </div>

                    <div className="mb-2">
                      <label className="block text-sm mb-1">Fecha</label>
                      <input type="date" className="w-full p-2 border rounded" onChange={(e) => setFormApptDate(e.target.value)} />
                    </div>

                    <div className="mb-2">
                      <label className="block text-sm mb-1">Nota</label>
                      <input type="text" className="w-full p-2 border rounded" onChange={(e) => setFormApptNote(e.target.value)} />
                    </div>

                    <div className="flex gap-2">
                      <Button onClick={async () => {
                        // intentar crear con selected
                        if (!selected) {
                          alert("Selecciona un paciente a la izquierda o en el selector.");
                          return;
                        }
                        if (!formApptDate) {
                          alert("Selecciona una fecha.");
                          return;
                        }
                        try {
                          await addDoc(collection(db, "appointments"), {
                            ownerId: selected.ownerId,
                            ownerName: selected.ownerName,
                            ownerEmail: selected.ownerEmail,
                            perroName: selected.perro?.nombre || "Sin nombre",
                            date: formApptDate,
                            note: formApptNote || "",
                            createdAt: serverTimestamp(),
                            status: "scheduled",
                          });
                          setFormApptDate("");
                          setFormApptNote("");
                          alert("Cita creada.");
                        } catch (err) {
                          console.error(err);
                          alert("Error creando cita.");
                        }
                      }} className="bg-sky-600 hover:bg-sky-700">Crear cita</Button>
                      <Button variant="ghost" onClick={() => { setFormApptDate(""); setFormApptNote(""); }}>Limpiar</Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </section>
          )}

          {/* Reportes */}
          {seccion === "reportes" && (
            <section>
              <h2 className="text-2xl font-semibold mb-4">📊 Reportes</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader><CardTitle>Riesgo promedio por paciente</CardTitle></CardHeader>
                  <CardContent className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={pacientes.map(p => ({
                        nombre: p.perro?.nombre || p.ownerName,
                        riesgo: Math.round((p.registros.reduce((a,r)=>a+(r.combined??r.combinado??r.riesgo??0),0) / (p.registros.length||1)) || 0)
                      }))}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="nombre" />
                        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} />
                        <Tooltip />
                        <Line type="monotone" dataKey="riesgo" stroke="#0ea5e9" />
                      </LineChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle>Servicios / Actividad (simple)</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-sm text-gray-600">Total pacientes: <strong>{pacientes.length}</strong></div>
                    <div className="text-sm text-gray-600 mt-2">Total citas próximas: <strong>{appointments.length}</strong></div>
                  </CardContent>
                </Card>
              </div>
            </section>
          )}

          
        </div>
      </main>
    </div>
  );
}

// Sidebar button
function SidebarButton({ icon, label, active, onClick }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-2 w-full px-3 py-2 rounded text-left ${active ? "bg-sky-600 text-white" : "text-gray-700 hover:bg-sky-50"}`}>
      {icon}
      <span>{label}</span>
    </button>
  );
}
