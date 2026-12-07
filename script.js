"use strict";
const BASE_URL = "https://lapticon-backend.onrender.com";
const FIREBASE_API_KEY = "AIzaSyAuh64b_I2OtC7KYuubCVx9plEe2pojp2M"; // clave pública de Firebase (no es secreta)

// La API solo acepta: disponible, tomada, vencida, entregada, recibida. "Cancelar" usa "vencida".
const ESTADO_CANCELAR = "vencida";
const CERRADOS = ["vencida", "entregada", "recibida"];
const FLUJO = ["disponible", "tomada", "entregada", "recibida"];
const ETIQUETA = { disponible: "Disponible", tomada: "En curso", entregada: "Entregada", recibida: "Recibida", vencida: "Cancelada" };
// Ciudades de respaldo: se usan si el servidor no responde, para que los selects nunca queden vacíos.
const CIUDADES_RESPALDO = [["Bogotá","Colombia"],["Medellín","Colombia"],["Cali","Colombia"],["Barranquilla","Colombia"],["Quito","Ecuador"],["Guayaquil","Ecuador"],["Lima","Perú"]].map(([nombre, pais]) => ({ nombre, pais }));
const FILTROS = {
  todas: { txt: "Todas", fn: () => true },
  disponible: { txt: "Disponibles", fn: (e) => e.estado === "disponible" },
  curso: { txt: "En curso", fn: (e) => e.estado === "tomada" },
  completadas: { txt: "Completadas", fn: (e) => ["entregada", "recibida"].includes(e.estado) },
  canceladas: { txt: "Canceladas", fn: (e) => e.estado === "vencida" },
};

const S = { token: null, email: "", demo: false, lista: [], ciudades: [], filtro: "todas", q: "", orden: "recientes", detalleId: null, cargando: false };
const $ = (id) => document.getElementById(id);

// ---------- Utilidades ----------
function el(tag, cls, texto) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (texto !== undefined) n.textContent = texto;
  return n;
}
function toast(msg, tipo = "") {
  const t = el("div", "toast " + tipo, msg);
  $("toasts").appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
function setStatus(node, texto, tipo = "") {
  node.textContent = texto;
  node.className = "status" + (tipo ? " " + tipo : "");
}
async function leerJSON(res) { try { return await res.json(); } catch { return null; } }
function mensajeError(data, porDefecto) {
  if (!data) return porDefecto;
  if (typeof data === "string") return data;
  if (data.error) return typeof data.error === "string" ? data.error : data.error.message || porDefecto;
  return data.message || porDefecto;
}
function fmt(valor, moneda) {
  const n = Number(valor);
  const t = Number.isNaN(n) ? String(valor ?? "") : n.toLocaleString("es-CO");
  return `${t} ${moneda || ""}`.trim();
}
function normalizarCiudades(data) {
  const lista = Array.isArray(data) ? data : data?.ciudades || [];
  return lista
    .map((c) => (typeof c === "string" ? { nombre: c, pais: "" } : { nombre: c.nombre || c.ciudad || c.name || "", pais: c.pais || c.country || "" }))
    .filter((c) => c.nombre);
}
function llenarSelect(select, ciudades, valorPrevio) {
  select.innerHTML = "";
  const ph = el("option", "", "Selecciona una ciudad");
  ph.value = "";
  select.appendChild(ph);
  const grupos = {};
  ciudades.forEach((c) => (grupos[c.pais || "Otros"] = grupos[c.pais || "Otros"] || []).push(c));
  Object.keys(grupos).sort().forEach((pais) => {
    const g = document.createElement("optgroup");
    g.label = pais;
    grupos[pais].forEach((c) => { const o = el("option", "", c.nombre); o.value = c.nombre; g.appendChild(o); });
    select.appendChild(g);
  });
  if (valorPrevio) select.value = valorPrevio;
}

// Llamada autenticada a la API (con tiempo máximo y errores legibles)
async function api(path, { method = "GET", body } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 45000);
  try {
    const res = await fetch(BASE_URL + path, {
      method, signal: ctl.signal,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${S.token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await leerJSON(res);
    if (res.status === 401 && !S.demo) { salir("Tu sesión expiró. Inicia sesión de nuevo."); throw new Error("Sesión expirada"); }
    if (!res.ok) throw new Error(mensajeError(data, `Error del servidor (${res.status})`));
    return data;
  } catch (e) {
    if (e.name === "AbortError") throw new Error("El servidor tardó demasiado en responder. Intenta de nuevo.");
    if (e instanceof TypeError) throw new Error("No hay conexión con el servidor.");
    throw e;
  } finally { clearTimeout(timer); }
}

// ---------- Tema ----------
function aplicarTema(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem("lapticon_tema", t); } catch {} }
(function () { try { const t = localStorage.getItem("lapticon_tema"); if (t) document.documentElement.dataset.theme = t; } catch {} })();
$("theme-btn").addEventListener("click", () => {
  const oscuro = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  aplicarTema(oscuro ? "light" : "dark");
});

// ---------- Sesión ----------
function guardarSesion(segundos) {
  try { sessionStorage.setItem("lapticon_s", JSON.stringify({ t: S.token, e: S.email, d: S.demo, x: Date.now() + (segundos - 120) * 1000 })); } catch {}
}
function entrar() {
  $("login-section").hidden = true;
  $("app-section").hidden = false;
  $("logout-btn").hidden = false;
  $("user-chip").hidden = false;
  $("user-chip").textContent = S.demo ? "Modo demo" : S.email;
  $("welcome-message").textContent = S.demo ? "Modo demo: los datos se guardan solo en tu navegador." : `Bienvenido, ${S.email}`;
  $("offline").hidden = true;
  cargarCiudades();
  cargarEncomiendas();
}
function salir(aviso) {
  S.token = null; S.email = ""; S.lista = []; S.demo = false; LAPTICON_DEMO.active = false;
  try { sessionStorage.removeItem("lapticon_s"); } catch {}
  $("app-section").hidden = true; $("login-section").hidden = false;
  $("logout-btn").hidden = true; $("user-chip").hidden = true;
  $("lista").innerHTML = ""; $("login-password").value = "";
  setStatus($("login-status"), "");
  if ($("detalle").open) $("detalle").close();
  if (aviso) toast(aviso, "error");
}
function restaurarSesion() {
  try {
    const s = JSON.parse(sessionStorage.getItem("lapticon_s"));
    if (s && s.x > Date.now()) { S.token = s.t; S.email = s.e; S.demo = !!s.d; LAPTICON_DEMO.active = S.demo; entrar(); return; }
  } catch {}
  try { sessionStorage.removeItem("lapticon_s"); } catch {}
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("login-email").value.trim(), password = $("login-password").value, status = $("login-status"), btn = $("login-btn");
  if (!email || !password) return setStatus(status, "Escribe tu correo y tu contraseña.", "error");
  btn.disabled = true;
  setStatus(status, "Ingresando...", "loading");
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const data = await leerJSON(res);
    if (!res.ok) {
      const cod = data?.error?.message || "";
      const tr = {
        INVALID_LOGIN_CREDENTIALS: "Correo o contraseña incorrectos.", INVALID_PASSWORD: "Correo o contraseña incorrectos.",
        EMAIL_NOT_FOUND: "Correo o contraseña incorrectos.", INVALID_EMAIL: "El correo no tiene un formato válido.",
        USER_DISABLED: "Esta cuenta está deshabilitada.", TOO_MANY_ATTEMPTS_TRY_LATER: "Demasiados intentos. Espera un momento e intenta de nuevo.",
      };
      return setStatus(status, tr[cod] || cod || "No se pudo iniciar sesión.", "error");
    }
    S.token = data.idToken; S.email = data.email || email; S.demo = false;
    guardarSesion(Number(data.expiresIn) || 3600);
    setStatus(status, "");
    entrar();
  } catch {
    setStatus(status, "No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.", "error");
  } finally { btn.disabled = false; }
});
$("demo-btn").addEventListener("click", () => {
  LAPTICON_DEMO.active = true; S.token = "demo"; S.email = "demo"; S.demo = true;
  guardarSesion(3600);
  entrar();
});
$("logout-btn").addEventListener("click", () => salir());
$("offline-demo").addEventListener("click", () => { salir(); $("demo-btn").click(); });

// ---------- Ciudades ----------
async function cargarCiudades() {
  const st = $("encomienda-status");
  setStatus(st, "Cargando ciudades…", "loading");
  let ciudades = [];
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    const res = await fetch(`${BASE_URL}/api/ciudades/ciudades`, { signal: ctl.signal }).finally(() => clearTimeout(timer));
    if (!res.ok) throw new Error();
    ciudades = normalizarCiudades(await res.json());
  } catch {}
  if (ciudades.length) {
    setStatus(st, "");
  } else {
    ciudades = CIUDADES_RESPALDO;
    if (!S.demo) setStatus(st, "Sin conexión con el servidor: se muestran ciudades de ejemplo.", "loading");
    else setStatus(st, "");
  }
  S.ciudades = ciudades;
  llenarSelect($("origen-select"), ciudades, $("origen-select").value);
  llenarSelect($("destino-select"), ciudades, $("destino-select").value);
  if (!S.cargando) render();
}
function paisDe(nombre) { return (S.ciudades.find((c) => c.nombre === nombre) || {}).pais || ""; }
$("swap-btn").addEventListener("click", () => {
  const o = $("origen-select"), d = $("destino-select"), t = o.value;
  o.value = d.value; d.value = t;
});

// ---------- Crear encomienda ----------
function marcar(ids, mal) { ids.forEach((id) => $(id).setAttribute("aria-invalid", mal ? "true" : "false")); }
$("encomienda-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const st = $("encomienda-status"), btn = $("encomienda-btn");
  const origen = $("origen-select").value, destino = $("destino-select").value, moneda = $("moneda-select").value;
  const valorTxt = $("valor-input").value.trim(), obs = $("observaciones-input").value.trim();
  marcar(["origen-select", "destino-select", "valor-input", "observaciones-input"], false);
  const falla = (msg, ids) => { marcar(ids, true); setStatus(st, msg, "error"); $(ids[0]).focus(); };

  if (!origen) return falla("Elige la ciudad de origen.", ["origen-select"]);
  if (!destino) return falla("Elige la ciudad de destino.", ["destino-select"]);
  if (origen === destino) return falla("El origen y el destino deben ser diferentes.", ["origen-select", "destino-select"]);
  const valor = Number(valorTxt.replace(",", "."));
  if (!valorTxt || Number.isNaN(valor) || valor <= 0) return falla("El valor debe ser un número mayor que 0.", ["valor-input"]);
  if (!obs) return falla("Escribe una observación (por ejemplo: caja pequeña).", ["observaciones-input"]);

  btn.disabled = true;
  setStatus(st, "Creando encomienda…", "loading");
  try {
    await api("/api/encomiendas", { method: "POST", body: { ciudadOrigen: origen, ciudadDestino: destino, valor, moneda, observaciones: obs } });
    setStatus(st, "");
    toast("Encomienda creada correctamente.", "ok");
    $("valor-input").value = ""; $("observaciones-input").value = "";
    cargarEncomiendas();
  } catch (err) { setStatus(st, err.message, "error"); }
  finally { btn.disabled = false; }
});

// ---------- Listado ----------
async function cargarEncomiendas() {
  const st = $("lista-status");
  S.cargando = true;
  render();
  const aviso = setTimeout(() => { if (S.cargando) setStatus(st, "El servidor gratuito puede tardar hasta un minuto en despertar…", "loading"); }, 4000);
  try {
    const data = await api("/api/encomiendas");
    S.lista = Array.isArray(data) ? data : [];
    $("offline").hidden = true;
    setStatus(st, "");
  } catch (err) {
    S.lista = [];
    const sinServidor = !S.demo && /conexión|tardó/.test(err.message);
    $("offline").hidden = !sinServidor;
    setStatus(st, sinServidor ? "" : err.message, "error");
  }
  finally { S.cargando = false; clearTimeout(aviso); }
  render();
}
function filtradas() {
  const q = S.q.trim().toLowerCase();
  let l = S.lista.filter(FILTROS[S.filtro].fn).filter((e) => !q || [e.ciudadOrigen, e.ciudadDestino, e.observaciones].join(" ").toLowerCase().includes(q));
  if (S.orden === "valor") l = [...l].sort((a, b) => Number(b.valor) - Number(a.valor));
  if (S.orden === "destino") l = [...l].sort((a, b) => String(a.ciudadDestino).localeCompare(String(b.ciudadDestino), "es"));
  return l;
}
function guia(id) { return "LP-" + String(id || "").replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase().padStart(6, "0"); }
function render() {
  const L = S.lista, cuenta = (k) => L.filter(FILTROS[k].fn).length;
  const tot = {};
  L.filter((e) => ["disponible", "tomada"].includes(e.estado)).forEach((e) => { const m = e.moneda || "?"; tot[m] = (tot[m] || 0) + Number(e.valor || 0); });
  $("st-valor").textContent = Object.entries(tot).map(([m, v]) => fmt(v, m)).join(" y ") || "—";

  const fb = $("filtros"); fb.innerHTML = "";
  Object.entries(FILTROS).forEach(([k, f]) => {
    const b = el("button", "seg seg-" + k); b.type = "button"; b.dataset.f = k;
    b.setAttribute("aria-pressed", String(S.filtro === k));
    b.append(el("span", "seg-n", S.cargando ? "–" : String(cuenta(k))), el("span", "seg-l", f.txt));
    fb.appendChild(b);
  });

  const cont = $("lista"); cont.innerHTML = "";
  if (S.cargando) { cont.append(el("div", "sk"), el("div", "sk"), el("div", "sk")); return; }
  const l = filtradas();
  if (!l.length) {
    cont.appendChild(el("div", "empty", L.length ? "Ninguna encomienda coincide con la búsqueda o el filtro." : !$("offline").hidden ? "Tus encomiendas aparecerán aquí cuando el servidor responda." : "Aún no tienes encomiendas. Crea la primera con el formulario."));
    return;
  }
  l.forEach((enc) => {
    const row = el("article", "enc" + (enc.estado === "vencida" ? " enc-cancelada" : ""));
    const main = el("button", "enc-main"); main.type = "button";
    main.setAttribute("aria-label", `Ver detalle: ${enc.ciudadOrigen} a ${enc.ciudadDestino}`);
    main.addEventListener("click", () => abrirDetalle(enc._id));
    const ruta = el("div", "enc-ruta");
    const punto = (ciudad) => { const d = el("div", "enc-punto"); d.append(el("span", "enc-ciudad", ciudad), el("span", "enc-pais", paisDe(ciudad) || "\u00a0")); return d; };
    ruta.append(punto(enc.ciudadOrigen), el("span", "enc-linea"), punto(enc.ciudadDestino));
    const pie = el("div", "enc-pie"); pie.append(el("span", "enc-obs", enc.observaciones || "Sin observaciones"), el("span", "enc-guia", guia(enc._id)));
    main.append(ruta, pie);
    const stub = el("div", "enc-stub");
    stub.append(el("span", "enc-valor", fmt(enc.valor, enc.moneda)), el("span", "badge badge-" + (enc.estado || "x"), ETIQUETA[enc.estado] || enc.estado || "—"));
    row.append(main, stub);
    cont.appendChild(row);
  });
}
$("filtros").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) { S.filtro = b.dataset.f; render(); } });
$("buscar").addEventListener("input", (e) => { S.q = e.target.value; render(); });
$("orden").addEventListener("change", (e) => { S.orden = e.target.value; render(); });
$("refresh-btn").addEventListener("click", () => { cargarCiudades(); cargarEncomiendas(); });

// ---------- Exportar CSV ----------
$("export-btn").addEventListener("click", () => {
  const l = filtradas();
  if (!l.length) return toast("No hay encomiendas para exportar.", "error");
  const esc = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = ["Origen,Destino,Observaciones,Estado,Valor,Moneda", ...l.map((e) => [e.ciudadOrigen, e.ciudadDestino, e.observaciones, ETIQUETA[e.estado] || e.estado, e.valor, e.moneda].map(esc).join(","))].join("\r\n");
  const a = el("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); a.download = "encomiendas.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ---------- Detalle, línea de tiempo y cambio de estado ----------
function abrirDetalle(id) { S.detalleId = id; pintarDetalle(); if (!$("detalle").open) $("detalle").showModal(); }
function pintarDetalle() {
  const enc = S.lista.find((e) => e._id === S.detalleId);
  if (!enc) return;
  $("det-titulo").textContent = `${enc.ciudadOrigen} → ${enc.ciudadDestino}`;
  $("det-meta").textContent = `Guía ${guia(enc._id)}, ${fmt(enc.valor, enc.moneda)}. ${enc.observaciones || "Sin observaciones"}`;
  const tl = $("det-timeline"); tl.innerHTML = ""; tl.className = "timeline" + (enc.estado === "vencida" ? " cancelada" : "");
  const idx = FLUJO.indexOf(enc.estado);
  FLUJO.forEach((s, i) => tl.appendChild(el("li", i < idx ? "done" : i === idx ? "current" : "", ETIQUETA[s])));
  setStatus($("det-aviso"), enc.estado === "vencida" ? "Esta encomienda fue cancelada." : "");
  const acc = $("det-acciones"); acc.innerHTML = "";
  if (S.demo && idx >= 0 && idx < FLUJO.length - 1) {
    const b = el("button", "btn primary", "Avanzar a «" + ETIQUETA[FLUJO[idx + 1]] + "» (demo)"); b.type = "button";
    b.addEventListener("click", () => cambiarEstado(enc._id, FLUJO[idx + 1])); acc.appendChild(b);
  }
  if (!CERRADOS.includes(enc.estado)) {
    const c = el("button", "btn ghost", "Cancelar encomienda"); c.type = "button"; let confirmar = false;
    c.addEventListener("click", () => {
      if (!confirmar) { confirmar = true; c.textContent = "¿Seguro? Pulsa de nuevo para cancelar"; c.className = "btn danger"; return; }
      cambiarEstado(enc._id, ESTADO_CANCELAR);
    });
    acc.appendChild(c);
  }
}
async function cambiarEstado(id, estado) {
  $("det-acciones").querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    await api(`/api/encomiendas/${id}/estado`, { method: "PUT", body: { estado } });
    const enc = S.lista.find((e) => e._id === id); if (enc) enc.estado = estado;
    toast(estado === ESTADO_CANCELAR ? "Encomienda cancelada." : `Estado actualizado: ${ETIQUETA[estado]}.`, "ok");
    render(); pintarDetalle();
  } catch (err) { toast(err.message, "error"); pintarDetalle(); }
}
$("det-cerrar").addEventListener("click", () => $("detalle").close());
$("detalle").addEventListener("click", (e) => { if (e.target === $("detalle")) $("detalle").close(); });

restaurarSesion();
