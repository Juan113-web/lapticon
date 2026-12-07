// Modo demo: simula el backend (ciudades y encomiendas) con localStorage para probar sin cuenta ni servidor.
(function () {
  const BASE = "https://lapticon-backend.onrender.com", K = "lapticon_demo";
  const d = { active: false };
  window.LAPTICON_DEMO = d;
  const CIUDADES = [["Bogotá","Colombia"],["Medellín","Colombia"],["Cali","Colombia"],["Barranquilla","Colombia"],["Quito","Ecuador"],["Guayaquil","Ecuador"],["Lima","Perú"]].map(([nombre, pais]) => ({ nombre, pais }));
  const ESTADOS = ["disponible", "tomada", "vencida", "entregada", "recibida"];
  const res = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  function load() {
    try { const l = JSON.parse(localStorage.getItem(K)); if (Array.isArray(l)) return l; } catch (e) {}
    const seed = [
      { _id: "d1", ciudadOrigen: "Bogotá", ciudadDestino: "Medellín", valor: 20, moneda: "USD", observaciones: "Caja pequeña", estado: "disponible" },
      { _id: "d2", ciudadOrigen: "Cali", ciudadDestino: "Quito", valor: 150000, moneda: "COP", observaciones: "Documentos", estado: "tomada" },
      { _id: "d3", ciudadOrigen: "Lima", ciudadDestino: "Bogotá", valor: 45, moneda: "USD", observaciones: "Paquete frágil", estado: "entregada" },
      { _id: "d4", ciudadOrigen: "Guayaquil", ciudadDestino: "Cali", valor: 80000, moneda: "COP", observaciones: "Ropa", estado: "recibida" },
      { _id: "d5", ciudadOrigen: "Barranquilla", ciudadDestino: "Lima", valor: 30, moneda: "USD", observaciones: "Regalo de cumpleaños", estado: "vencida" }
    ];
    save(seed); return seed;
  }
  const save = l => { try { localStorage.setItem(K, JSON.stringify(l)); } catch (e) {} };
  const orig = window.fetch.bind(window);
  window.fetch = async (url, opt = {}) => {
    url = String(url);
    if (!d.active || !url.startsWith(BASE)) return orig(url, opt);
    const p = url.slice(BASE.length), met = (opt.method || "GET").toUpperCase();
    let b = {}; try { b = opt.body ? JSON.parse(opt.body) : {}; } catch (e) {}
    if (p === "/api/ciudades/paises") return res([...new Set(CIUDADES.map(c => c.pais))]);
    if (p === "/api/ciudades/ciudades") return res(CIUDADES);
    if (p === "/api/encomiendas" && met === "GET") return res(load());
    if (p === "/api/encomiendas" && met === "POST") {
      const ciudades = CIUDADES.map(c => c.nombre);
      if (!ciudades.includes(b.ciudadOrigen) || !ciudades.includes(b.ciudadDestino)) return res({ error: "Ciudad no válida" }, 400);
      if (b.ciudadOrigen === b.ciudadDestino) return res({ error: "El origen y el destino deben ser diferentes" }, 400);
      if (!(Number(b.valor) > 0)) return res({ error: "El valor debe ser mayor que 0" }, 400);
      const l = load(), e = { _id: "d" + Date.now().toString(36), ciudadOrigen: b.ciudadOrigen, ciudadDestino: b.ciudadDestino, valor: Number(b.valor), moneda: b.moneda, observaciones: b.observaciones || "", estado: "disponible" };
      l.unshift(e); save(l); return res(e, 201);
    }
    const m = p.match(/^\/api\/encomiendas\/([^/]+)\/estado$/);
    if (m && met === "PUT") {
      if (!ESTADOS.includes(b.estado)) return res({ error: "Estado no válido" }, 400);
      const l = load(), e = l.find(x => x._id === m[1]);
      if (!e) return res({ error: "Encomienda no encontrada" }, 404);
      e.estado = b.estado; save(l); return res(e);
    }
    return res({ error: "No encontrado" }, 404);
  };
})();
