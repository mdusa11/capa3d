import { createContext, useContext } from 'react'

// App comparte con las vistas nuevas: la clave, op (llama a la API, recarga y avisa) y recargar.
export const Sesion = createContext(null)
export const useSesion = () => useContext(Sesion)
