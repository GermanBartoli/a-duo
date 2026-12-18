import { cancion } from "./musica.js";

const selecciones = [
  ["dormir", "Dormir juntos", [
    ["UfcAVejslrU", "Weightless", "Marconi Union"],
    ["LlvUepMa31o", "Clair de lune", "Claude Debussy"],
    ["2WfaotSK3mI", "Gymnopédie n.º 1", "Erik Satie"]
  ]],
  ["estudiar", "Estudiar", [
    ["4VR-6AS0-l4", "Nuvole Bianche", "Ludovico Einaudi · piano"],
    ["p29JUpsOSTE", "Nocturno en mi bemol mayor", "Frédéric Chopin"],
    ["0kYc55bXJFI", "Near Light", "Ólafur Arnalds"]
  ]],
  ["viajar", "Viajar", [
    ["TW9d8vYrVFQ", "Sky High", "Elektronomia"],
    ["K4DyBUG242c", "On & On", "Cartoon, Jéja y Daniel Levi"],
    ["3nQNiWdeH2Q", "Heroes Tonight", "Janji y Johnning"]
  ]],
  ["alegria", "Arriba el ánimo", [
    ["J2X5mJ3HDYE", "Invincible", "DEAF KEV"],
    ["6FNHe3kf8_s", "Nekozilla", "Different Heaven"],
    ["__CRWE-L45k", "Symbolism", "Electro-Light"]
  ]],
  ["romance", "Enamorados", [
    ["DsLyMqv7AgM", "Te guardo", "Silvana Estrada"],
    ["3G8CM-6BZC4", "Perfect", "Boyce Avenue"],
    ["tyoAsprwDRc", "Can't Help Falling in Love", "Kina Grannis"]
  ]],
  ["nostalgia", "Nostalgia", [
    ["QnKqLBilC9o", "Crimen · guitarra acústica", "Diego Ruiz"],
    ["BG9rW-hYikw", "Thinking Out Loud", "Boyce Avenue"],
    ["ZgPXPCffL5U", "De música ligera · guitarra acústica", "Diego Ruiz"]
  ]]
];

export const momentos = selecciones.map(([id, titulo]) => ({ id, titulo }));

export function seleccion(id) {
  return selecciones.find(fila => fila[0] === id)?.[2].map(([codigo, title, author_name]) =>
    cancion("https://youtu.be/" + codigo, { title, author_name }));
}
