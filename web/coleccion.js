import { claveTema } from "../servidor/detalles.js";
import { momentos } from "../servidor/momentos.js";

export function iniciarColeccion(enviar, mensaje, boton, crear) {
  const el = id => document.getElementById(id);
  const ventana = el("seleccion");
  let yo, nombres = [], favoritas = [], persona, momento, cancion;
  function fila(tema, tocar, quitar) {
    const li = crear("li");
    li.className = "fila";
    const temaBoton = boton("Escuchar " + tema.titulo, tocar);
    temaBoton.className = "tema";
    const info = crear("span");
    info.append(crear("strong", tema.titulo), crear("small", tema.artista || tema.fuente));
    if (tema.imagen) {
      const img = crear("img");
      img.src = tema.imagen;
      img.alt = "";
      img.loading = "lazy";
      temaBoton.append(img);
    }
    temaBoton.append(info);
    li.append(temaBoton);
    if (quitar) li.append(boton("Quitar de la selección " + tema.titulo, quitar, "borrar"));
    return li;
  }

  function mostrarFavoritas() {
    const lista = favoritas.filter(f => f.autor === persona);
    el("personas").replaceChildren(...nombres.map((nombre, i) => {
      const b = boton("Favoritas de " + nombre, () => { persona = i; mostrarFavoritas(); });
      b.textContent = nombre;
      b.setAttribute("aria-pressed", String(i === persona));
      return b;
    }));
    el("sinFavoritas").hidden = !!lista.length;
    el("sinFavoritas").textContent = persona === yo ? "Tocá el corazón de una canción para guardarla." : "Todavía no hay canciones guardadas.";
    el("todas").hidden = !lista.length;
    el("favoritas").replaceChildren(...lista.map(({ tema, clave }) => fila(tema,
      () => enviar("escucharFavorita", { autor: persona, clave }),
      yo === persona ? () => enviar("favorita", { quitar: clave }) : null)));
    for (const b of document.querySelectorAll("[data-favorita]")) marcar(b);
  }

  function marcar(b) {
    const propia = favoritas.some(f => f.autor === yo && f.clave === b.dataset.favorita);
    b.setAttribute("aria-pressed", String(propia));
    b.setAttribute("aria-label", (propia ? "Quitar de mis favoritas " : "Agregar a mis favoritas ") + b.dataset.titulo);
    b.title = b.getAttribute("aria-label");
  }

  function ver(item) {
    momento = item.id;
    cancion = null;
    el("titulo-seleccion").textContent = item.titulo;
    el("opcionesMomento").hidden = true;
    el("temasMomento").replaceChildren();
    el("oirMomento").hidden = true;
    el("detalleMomento").textContent = "Cargando…";
    if (enviar("verMomento", { momento })) ventana.showModal();
  }

  function agregar(tema) {
    cancion = tema;
    momento = null;
    el("titulo-seleccion").textContent = "Agregar a una playlist";
    el("opcionesMomento").hidden = false;
    el("temasMomento").replaceChildren();
    el("detalleMomento").textContent = tema.titulo;
    el("oirMomento").hidden = true;
    ventana.showModal();
  }

  for (const item of momentos) {
    for (const destino of ["momentos","opcionesMomento"]) {
      const b = boton(item.titulo, () => {
        if (destino === "momentos") return ver(item);
        momento = item.id;
        enviar("momento", { momento, id: cancion.id });
      });
      b.dataset.momento = item.id;
      b.append(crear("span", item.titulo));
      el(destino).append(b);
    }
  }

  function escuchar(clave) {
    if (enviar("escucharMomento", { momento, clave })) ventana.close();
  }
  el("oirMomento").onclick = () => escuchar();
  el("todas").onclick = () => enviar("escucharFavorita", { autor: persona });
  return {
    botones(tema) {
      const b = boton("Favorita", () => {
        const propia = b.getAttribute("aria-pressed") === "true";
        if (!propia) persona = yo;
        enviar("favorita", propia ? { quitar: claveTema(tema) } : { id: tema.id });
      }, "corazon");
      b.dataset.favorita = claveTema(tema);
      b.dataset.titulo = tema.titulo;
      marcar(b);
      return [b, boton("Agregar a una playlist " + tema.titulo, () => agregar(tema), "mas")];
    },
    recibir(dato) {
      if (dato.yo) {
        yo = dato.yo.id;
        nombres = dato.nombres;
        persona ??= yo;
        if (ventana.open && momento && !cancion) enviar("verMomento", { momento });
      }
      if (dato.favoritas) {
        favoritas = dato.favoritas;
        mostrarFavoritas();
      }
      if (!ventana.open) return;
      if (dato.accion === "momento") el("detalleMomento").textContent = dato.error;
      if (!dato.momento || dato.momento !== momento) return;
      if (cancion) {
        ventana.close();
        mensaje("Canción agregada a " + momentos.find(m => m.id === momento).titulo + ".");
        return;
      }
      el("detalleMomento").textContent = dato.temas.length ? "" : "Usá + en una canción de la cola para agregarla.";
      el("oirMomento").hidden = !dato.temas.length;
      el("temasMomento").replaceChildren(...dato.temas.map(t => fila(t, () => escuchar(claveTema(t)),
        () => enviar("momento", { momento, quitar: claveTema(t) }))));
    }
  };
}
