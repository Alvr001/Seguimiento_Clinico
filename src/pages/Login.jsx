import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db } from "../firebaseConfig";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";

function PawPulseMark({ className }) {
  return (
    <svg viewBox="0 0 40 32" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 20 H10 L13 12 L17 26 L21 8 L25 22 L28 16 H38" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Login() {
  const navigate = useNavigate();
  const [modo, setModo] = useState("login");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");

  const vetAccount = {
    email: "veterinario@parvotracker.com",
    password: "123456",
    name: "Dr. Veterinario",
    type: "vet",
  };

  const handleLogin = async () => {
    setError("");

    try {
      if (correo === vetAccount.email && password === vetAccount.password) {
        localStorage.setItem("user", JSON.stringify(vetAccount));
        navigate("/dashboard-vet");
        return;
      }

      const userCredential = await signInWithEmailAndPassword(auth, correo, password);
      const uid = userCredential.user.uid;

      const userDoc = await getDoc(doc(db, "owners", uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        localStorage.setItem("user", JSON.stringify(userData));
        navigate("/dashboard-owner");
      } else {
        setError("No se encontró el perfil del usuario.");
      }
    } catch (err) {
      setError("Correo o contraseña incorrectos.");
    }
  };

  const handleRegister = async () => {
    setError("");
    if (!nombre || !correo || !password) {
      setError("Complete todos los campos.");
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, correo, password);
      const uid = userCredential.user.uid;

      const newUser = {
        uid,
        name: nombre,
        email: correo,
        type: "owner",
        pacientes: [],
      };

      await setDoc(doc(db, "owners", uid), newUser);

      localStorage.setItem("user", JSON.stringify(newUser));
      navigate("/dashboard-owner");
    } catch (err) {
      setError("Error al crear la cuenta: " + err.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-50 via-gray-50 to-sky-100 dark:from-gray-900 dark:via-gray-900 dark:to-blue-950 px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <PawPulseMark className="w-16 h-12 text-sky-600 dark:text-sky-300 mb-3" />
          <h1 className="text-3xl font-display font-semibold text-sky-800 dark:text-sky-200">ParvoTracker</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Seguimiento clínico de parvovirosis canina</p>
        </div>

        <div className="card">
          <div className="flex mb-6 rounded-lg bg-gray-100 dark:bg-gray-700 p-1">
            <button
              onClick={() => setModo("login")}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                modo === "login"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-gray-600 dark:text-gray-300"
              }`}
            >
              Iniciar sesión
            </button>
            <button
              onClick={() => setModo("register")}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                modo === "register"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-gray-600 dark:text-gray-300"
              }`}
            >
              Registrarse
            </button>
          </div>

          <div className="space-y-4">
            {modo === "register" && (
              <input
                type="text"
                placeholder="Nombre completo"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
              />
            )}

            <input
              type="email"
              placeholder="Correo electrónico"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
            />

            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none"
            />
          </div>

          {error && <p className="text-red-600 dark:text-red-400 text-sm mt-3">{error}</p>}

          <button
            onClick={modo === "login" ? handleLogin : handleRegister}
            className="w-full btn-primary mt-5"
          >
            {modo === "login" ? "Ingresar" : "Crear cuenta"}
          </button>

          <p className="mt-4 text-center text-sm text-gray-500 dark:text-gray-400">
            {modo === "login" ? "¿No tienes una cuenta? " : "¿Ya tienes una cuenta? "}
            <button
              onClick={() => setModo(modo === "login" ? "register" : "login")}
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
            >
              {modo === "login" ? "Regístrate aquí" : "Inicia sesión"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
