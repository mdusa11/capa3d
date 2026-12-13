// Datos inventados para ?demo (no salen del bundle normal: se cargan solo con ?demo).
const svg = (bg, cuerpo, gorro) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><ellipse cx="60" cy="78" rx="30" ry="30" fill="${cuerpo}"/><circle cx="60" cy="48" r="20" fill="${cuerpo}"/><path d="M40 40 L60 8 L80 40 Z" fill="${gorro}"/><circle cx="60" cy="9" r="5" fill="#fff"/><circle cx="52" cy="48" r="2.6" fill="#17181B"/><circle cx="68" cy="48" r="2.6" fill="#17181B"/></svg>`)
const llavero = (bg, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><circle cx="60" cy="26" r="9" fill="none" stroke="#9A9CA3" stroke-width="4"/><rect x="26" y="40" width="68" height="44" rx="12" fill="${c}"/><rect x="36" y="55" width="48" height="6" rx="3" fill="#fff" opacity=".9"/><rect x="36" y="67" width="30" height="6" rx="3" fill="#fff" opacity=".7"/></svg>`)
const letrero = (bg, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><rect x="14" y="34" width="92" height="52" rx="10" fill="${c}"/><text x="60" y="68" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="20" fill="#fff">Gracias</text></svg>`)
const trabajo = (bg, c1, c2) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><rect x="18" y="62" width="84" height="40" rx="10" fill="${c1}"/><rect x="30" y="34" width="60" height="38" rx="12" fill="${c2}"/><circle cx="60" cy="24" r="8" fill="#fff"/></svg>`)
export const datosDemo = {
  activo: true, titulo: 'Catálogo Capa 3D', intro: 'Impresión 3D personalizada. Elige lo que te guste, ponle tu nombre y te lo hacemos.',
  whatsapp: '5233 5555 0101'.replace(/\s/g, ''), instagram: 'capa.demo',
  productos: [
    { id: 'd1', nombre: 'Reno con nombre', descripcion: 'Adorno navideño de 10 cm con tu nombre grabado en la placa. Colores a elegir.', categoria: 'Navidad', foto: svg('#F1E4D0', '#8A5A3C', '#DC5620'), precio: 120, piezas: [] },
    { id: 'd2', nombre: 'Santa Claus', descripcion: 'Santa con gorro rojo y barba blanca.', categoria: 'Navidad', foto: svg('#F6DEDA', '#F3D2B8', '#C0392B'), precio: 140, piezas: [] },
    { id: 'd3', nombre: 'Muñeco de nieve', descripcion: 'Con bufanda y gorro. Combina con el resto de la colección.', categoria: 'Navidad', foto: svg('#DCE9EF', '#FFFFFF', '#1F6B5B'), precio: 110, piezas: [] },
    { id: 'd4', nombre: 'Set Grinch para la mesa', descripcion: 'Escena completa para la mesa del 24: se imprime por piezas y se arma en casa.', categoria: 'Navidad', foto: svg('#E4EFE7', '#2E8B57', '#C0392B'), precio: 450, piezas: ['Grinch', 'Árbol', 'Letreros/flechas', 'Maceta', 'Postes y patas', 'Sillón', 'Base de nieve'] },
    { id: 'd5', nombre: 'Llavero con nombre', descripcion: 'Llavero de 8 cm, hasta 12 letras. Elige el color.', categoria: 'Llaveros', foto: llavero('#EEF3F6', '#1F6B5B'), precio: 60, piezas: [] },
    { id: 'd6', nombre: 'Llavero NFC', descripcion: 'Toca con el celular y abre tu perfil, tu menú o tus reseñas.', categoria: 'Llaveros', foto: llavero('#F7EEE8', '#DC5620'), precio: null, piezas: [] },
    { id: 'd7', nombre: 'Letrero de reseñas', descripcion: 'Con QR a tus reseñas de Google. Para mostrador o pared.', categoria: 'Letreros', foto: letrero('#EEF0F7', '#3F5A8C'), precio: 220, piezas: [] },
    { id: 'd8', nombre: 'Regalo a la medida', descripcion: 'Cuéntanos la idea y la diseñamos contigo.', categoria: 'Personalizados', foto: null, precio: null, piezas: [] },
  ],
  galeria: [
    { id: 'g1', foto: trabajo('#F1E4D0', '#8A5A3C', '#DC5620'), descripcion: 'Renos con nombre para una tienda' }, { id: 'g2', foto: trabajo('#F6DEDA', '#C0392B', '#F3D2B8'), descripcion: 'Santa y muñeco de nieve' },
    { id: 'g3', foto: trabajo('#EBDDCB', '#B98B63', '#1F6B5B'), descripcion: 'Osos para fin de curso' }, { id: 'g4', foto: trabajo('#DCE9EF', '#3F5A8C', '#FFFFFF'), descripcion: 'Esferas con nombre' },
    { id: 'g5', foto: trabajo('#E4EFE7', '#2E8B57', '#C0392B'), descripcion: 'Set Grinch de mesa' }, { id: 'g6', foto: trabajo('#EEF3F6', '#1F6B5B', '#DC5620'), descripcion: null },
  ],
}
