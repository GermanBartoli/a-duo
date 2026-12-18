const el = id => document.getElementById(id);
const sistema = matchMedia("(prefers-color-scheme: dark)");

function fotoLocal(archivo) {
  return new Promise((resolve, reject) => {
    const abrir = indexedDB.open("aduo", 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore("apariencia");
    abrir.onerror = () => reject(abrir.error);
    abrir.onsuccess = () => {
      const db = abrir.result;
      const tx = db.transaction("apariencia", archivo === undefined ? "readonly" : "readwrite");
      const tienda = tx.objectStore("apariencia");
      const pedido = archivo === undefined ? tienda.get("foto") : archivo ? tienda.put(archivo, "foto") : tienda.delete("foto");
      tx.oncomplete = () => { db.close(); resolve(pedido.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

export function iniciarPreferencias() {
  const cuerpo = document.body;
  let fondo = localStorage.getItem("fondo") || "original", url, instalacion;
  const estado = el("avisoFondo");
  function aplicarTema(tipo) {
    localStorage.setItem("tema", tipo);
    const oscuro = tipo === "oscuro" || (tipo === "sistema" && sistema.matches);
    document.documentElement.classList.toggle("oscuro", oscuro);
    document.querySelector('meta[name="theme-color"]').content = oscuro ? "#191523" : "#fff9f5";
    for (const id of ["claro","oscuro","sistema"]) el(id).setAttribute("aria-pressed", String(id === tipo));
  }
  const actualizar = () => aplicarTema(localStorage.getItem("tema") || "claro");
  sistema.addEventListener("change", actualizar);
  actualizar();
  for (const id of ["claro","oscuro","sistema"]) el(id).onclick = () => aplicarTema(id);

  function mostrar(tipo, archivo) {
    if (url) URL.revokeObjectURL(url);
    url = archivo ? URL.createObjectURL(archivo) : null;
    cuerpo.style.setProperty("--foto", url ? "url(" + url + ")" : "url(/atardecer.svg)");
    cuerpo.classList.toggle("conFondo", tipo !== "original");
    for (const id of ["original","atardecer","personalizar"]) el(id).setAttribute("aria-pressed", String(tipo === id));
    fondo = tipo;
    localStorage.setItem("fondo", tipo);
  }
  if (fondo === "personalizar") {
    fotoLocal().then(archivo => {
      if (fondo === "personalizar") mostrar(archivo ? fondo : "original", archivo);
    }).catch(() => mostrar("original"));
  } else mostrar(fondo);
  for (const id of ["original", "atardecer"]) el(id).onclick = () => {
    mostrar(id);
    fotoLocal(null).catch(() => {});
    estado.textContent = "Tu foto se guarda solo en este dispositivo.";
  };
  el("personalizar").onclick = () => el("fondo").click();
  el("fondo").onchange = async e => {
    const foto = e.target.files[0];
    e.target.value = "";
    if (!foto) return;
    if (!["image/jpeg","image/webp","image/png"].includes(foto.type)) {
      estado.textContent = "Elegí una foto JPG, PNG o WebP.";
      return;
    }
    try {
      await fotoLocal(foto);
      mostrar("personalizar", foto);
      estado.textContent = "Foto guardada en este dispositivo.";
    } catch { estado.textContent = "No se pudo guardar la foto en este dispositivo."; }
  };
  el("ajustes").onclick = () => el("preferencias").showModal();
  const instalado = () => {
    el("instalar").hidden = true;
    el("guia").textContent = "A Dúo está instalada.";
  };
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); instalacion = e; });
  window.addEventListener("appinstalled", instalado);
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) instalado();
  el("instalar").onclick = async () => {
    if (instalacion) {
      const aviso = instalacion;
      instalacion = null;
      await aviso.prompt();
      return;
    }
    el("guia").textContent = "En iPhone, abrí Compartir en Safari y elegí Agregar a inicio. En Android, abrí el menú de Chrome y elegí Agregar a la pantalla principal o Instalar aplicación.";
  };
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      el("guia").textContent = "Volvé a ingresar a la sala para habilitar la instalación.";
    });
  }
}
