const BASE_URL = "https://lapticon-backend.onrender.com";
const FIREBASE_API_KEY = "AIzaSyAuh64b_I2OtC7KYuubCVx9plEe2pojp2M";

// La API no acepta "cancelada". Los estados válidos son:
// disponible, tomada, vencida, entregada, recibida.
// Para "cancelar" usamos "vencida", el estado que cierra la encomienda.
const ESTADO_CANCELAR = "vencida";
const ESTADOS_CERRADOS = ["vencida", "entregada", "recibida"];

let idToken = null;
let uid = null;

// ---------- Utilidades ----------

const $ = (id) => document.getElementById(id);

// Muestra un mensaje en un <p class="status"> con un tipo: "ok", "error" o "loading"
function setStatus(el, texto, tipo = "") {
  el.textContent = texto;
  el.className = "status" + (tipo ? " " + tipo : "");
}

// Saca un mensaje de error legible de la respuesta de la API
function mensajeError(data, porDefecto) {
  if (!data) return porDefecto;
  if (typeof data === "string") return data;
  if (data.error) {
    return typeof data.error === "string" ? data.error : data.error.message || porDefecto;
  }
  return data.message || porDefecto;
}

// Lee el JSON sin romperse si la respuesta viene vacía
async function leerJSON(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

// Convierte la respuesta de ciudades a una lista de { nombre, pais }
function normalizarCiudades(data) {
  const lista = Array.isArray(data) ? data : data?.ciudades || [];
  return lista
    .map((c) => {
      if (typeof c === "string") return { nombre: c, pais: "" };
      return {
        nombre: c.nombre || c.ciudad || c.name || "",
        pais: c.pais || c.country || "",
      };
    })
    .filter((c) => c.nombre);
}

function llenarSelect(select, ciudades) {
  select.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Selecciona una ciudad";
  select.appendChild(placeholder);

  // Si las ciudades traen país, las agrupamos por país
  const hayPais = ciudades.some((c) => c.pais);
  if (!hayPais) {
    ciudades.forEach((c) => select.appendChild(crearOpcion(c.nombre)));
    return;
  }

  const grupos = {};
  ciudades.forEach((c) => {
    const clave = c.pais || "Otros";
    (grupos[clave] = grupos[clave] || []).push(c);
  });
  Object.keys(grupos)
    .sort()
    .forEach((pais) => {
      const group = document.createElement("optgroup");
      group.label = pais;
      grupos[pais].forEach((c) => group.appendChild(crearOpcion(c.nombre)));
      select.appendChild(group);
    });
}

function crearOpcion(nombre) {
  const opt = document.createElement("option");
  opt.value = nombre;
  opt.textContent = nombre;
  return opt;
}

function formatearValor(valor, moneda) {
  const n = Number(valor);
  const texto = Number.isNaN(n) ? String(valor ?? "") : n.toLocaleString("es-CO");
  return `${texto} ${moneda || ""}`.trim();
}

// ---------- Bloque 1: Login ----------

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("login-email").value.trim();
  const password = $("login-password").value;
  const status = $("login-status");
  const btn = $("login-btn");

  if (!email || !password) {
    setStatus(status, "Escribe tu correo y tu contraseña.", "error");
    return;
  }

  btn.disabled = true;
  setStatus(status, "Ingresando...", "loading");

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    const data = await leerJSON(res);

    if (!res.ok) {
      const codigo = data?.error?.message || "";
      const traducciones = {
        INVALID_LOGIN_CREDENTIALS: "Correo o contraseña incorrectos.",
        INVALID_PASSWORD: "Correo o contraseña incorrectos.",
        EMAIL_NOT_FOUND: "Correo o contraseña incorrectos.",
        INVALID_EMAIL: "El correo no tiene un formato válido.",
        USER_DISABLED: "Esta cuenta está deshabilitada.",
        TOO_MANY_ATTEMPTS_TRY_LATER: "Demasiados intentos. Espera un momento e intenta de nuevo.",
      };
      setStatus(status, traducciones[codigo] || codigo || "No se pudo iniciar sesión.", "error");
      return;
    }

    idToken = data.idToken;
    uid = data.localId;

    $("login-section").hidden = true;
    $("app-section").hidden = false;
    $("welcome-message").textContent = `Bienvenido, ${data.email || email}`;

    cargarCiudades();
    cargarEncomiendas();
  } catch (err) {
    setStatus(status, "No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.", "error");
  } finally {
    btn.disabled = false;
  }
});

// ---------- Bloque 2: Catálogo de ciudades ----------

async function cargarCiudades() {
  const status = $("ciudades-status");
  setStatus(status, "Cargando ciudades... (el servidor puede tardar unos segundos en despertar)", "loading");

  try {
    const [paisesRes, ciudadesRes] = await Promise.all([
      fetch(`${BASE_URL}/api/ciudades/paises`),
      fetch(`${BASE_URL}/api/ciudades/ciudades`),
    ]);

    if (!paisesRes.ok || !ciudadesRes.ok) {
      throw new Error("Respuesta no válida del servidor");
    }

    // Los países se leen para completar el catálogo; las ciudades llenan los selects
    await paisesRes.json();
    const ciudadesData = await ciudadesRes.json();
    const ciudades = normalizarCiudades(ciudadesData);

    if (ciudades.length === 0) {
      setStatus(status, "No hay ciudades disponibles por ahora.", "error");
      return;
    }

    llenarSelect($("origen-select"), ciudades);
    llenarSelect($("destino-select"), ciudades);
    setStatus(status, "");
  } catch (err) {
    setStatus(status, "No se pudieron cargar las ciudades. Recarga la página e intenta de nuevo.", "error");
  }
}

// ---------- Bloque 3: Crear encomienda ----------

$("encomienda-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("encomienda-status");
  const btn = $("encomienda-btn");

  const ciudadOrigen = $("origen-select").value;
  const ciudadDestino = $("destino-select").value;
  const valorTexto = $("valor-input").value.trim();
  const moneda = $("moneda-select").value;
  const observaciones = $("observaciones-input").value.trim();

  // Validación en el cliente: ningún campo vacío
  if (!ciudadOrigen || !ciudadDestino || !valorTexto || !moneda || !observaciones) {
    setStatus(status, "Completa todos los campos antes de enviar.", "error");
    return;
  }
  if (ciudadOrigen === ciudadDestino) {
    setStatus(status, "El origen y el destino deben ser diferentes.", "error");
    return;
  }
  const valor = Number(valorTexto.replace(",", "."));
  if (Number.isNaN(valor) || valor <= 0) {
    setStatus(status, "El valor debe ser un número mayor que 0.", "error");
    return;
  }

  const body = { ciudadOrigen, ciudadDestino, valor, moneda, observaciones };

  btn.disabled = true;
  setStatus(status, "Creando encomienda...", "loading");

  try {
    const res = await fetch(`${BASE_URL}/api/encomiendas`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
    });
    const data = await leerJSON(res);

    if (!res.ok) {
      setStatus(status, mensajeError(data, "No se pudo crear la encomienda."), "error");
      return;
    }

    setStatus(status, "Encomienda creada correctamente.", "ok");
    $("valor-input").value = "";
    $("observaciones-input").value = "";
    cargarEncomiendas();
  } catch (err) {
    setStatus(status, "No hay conexión con el servidor. Intenta de nuevo.", "error");
  } finally {
    btn.disabled = false;
  }
});

// ---------- Bloque 4: Listar mis encomiendas ----------

async function cargarEncomiendas() {
  const status = $("lista-status");
  const tbody = $("encomiendas-body");
  setStatus(status, "Cargando tus encomiendas...", "loading");

  try {
    const res = await fetch(`${BASE_URL}/api/encomiendas`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const data = await leerJSON(res);

    if (!res.ok) {
      setStatus(status, mensajeError(data, "No se pudieron cargar tus encomiendas."), "error");
      return;
    }

    const lista = Array.isArray(data) ? data : [];
    tbody.innerHTML = "";

    if (lista.length === 0) {
      setStatus(status, "Aún no tienes encomiendas. Crea la primera con el formulario de arriba.");
      return;
    }

    lista.forEach((enc) => tbody.appendChild(crearFila(enc)));
    setStatus(status, "");
  } catch (err) {
    setStatus(status, "No hay conexión con el servidor. Intenta de nuevo.", "error");
  }
}

function crearFila(enc) {
  const tr = document.createElement("tr");
  tr.dataset.id = enc._id;

  const celdas = [
    enc.ciudadOrigen,
    enc.ciudadDestino,
    enc.observaciones || "—",
    null, // estado (badge)
    formatearValor(enc.valor, enc.moneda),
  ];

  celdas.forEach((texto, i) => {
    const td = document.createElement("td");
    if (i === 2) {
      td.className = "obs-cell";
      td.textContent = texto;
    } else if (i === 3) {
      td.className = "estado-cell";
      td.appendChild(crearBadge(enc.estado));
    } else {
      td.textContent = texto ?? "";
    }
    tr.appendChild(td);
  });

  const tdAccion = document.createElement("td");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-cancelar";
  btn.textContent = "Cancelar";
  btn.disabled = ESTADOS_CERRADOS.includes(enc.estado);
  btn.addEventListener("click", () => cancelarEncomienda(enc._id));
  tdAccion.appendChild(btn);
  tr.appendChild(tdAccion);

  return tr;
}

function crearBadge(estado) {
  const span = document.createElement("span");
  span.className = "badge badge-" + (estado || "desconocido");
  span.textContent = estado || "desconocido";
  return span;
}

// ---------- Bloque 5 (reto): cambiar estado ----------

async function cancelarEncomienda(encomiendaId) {
  const status = $("lista-status");
  const fila = document.querySelector(`tr[data-id="${encomiendaId}"]`);
  const btn = fila?.querySelector(".btn-cancelar");

  if (btn) btn.disabled = true;
  setStatus(status, "Cancelando encomienda...", "loading");

  try {
    const res = await fetch(`${BASE_URL}/api/encomiendas/${encomiendaId}/estado`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ estado: ESTADO_CANCELAR }),
    });
    const data = await leerJSON(res);

    if (!res.ok) {
      if (btn) btn.disabled = false;
      setStatus(status, mensajeError(data, "No se pudo cancelar la encomienda."), "error");
      return;
    }

    // Actualiza solo la fila, sin recargar la página
    if (fila) {
      const celdaEstado = fila.querySelector(".estado-cell");
      celdaEstado.innerHTML = "";
      celdaEstado.appendChild(crearBadge(ESTADO_CANCELAR));
    }
    setStatus(status, "Encomienda cancelada.", "ok");
  } catch (err) {
    if (btn) btn.disabled = false;
    setStatus(status, "No hay conexión con el servidor. Intenta de nuevo.", "error");
  }
}

// ---------- Modo demo y cierre de sesión ----------

$("demo-btn").addEventListener("click", () => {
  LAPTICON_DEMO.active = true;
  idToken = "demo";
  uid = "demo";
  $("login-section").hidden = true;
  $("app-section").hidden = false;
  $("welcome-message").textContent = "Modo demo: los datos se guardan solo en tu navegador.";
  cargarCiudades();
  cargarEncomiendas();
});

$("logout-btn").addEventListener("click", () => {
  idToken = null;
  uid = null;
  LAPTICON_DEMO.active = false;
  $("app-section").hidden = true;
  $("login-section").hidden = false;
  $("encomiendas-body").innerHTML = "";
  $("login-password").value = "";
  setStatus($("login-status"), "");
});
