export const PERMISOS = ['paquetes', 'incidencias', 'clientes', 'calculadora'];
export const ESTADOS = ['abierta', 'en_proceso', 'resuelta', 'cerrada'];
export function permisosValidos(value) {
 return Array.isArray(value) && value.every(p => PERMISOS.includes(p));
}
export function configValida(data) {
 if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
 const campos = { aereo: ['tarifaPorLibra','libraMinima','umbralImpuestos'], maritimo: ['tarifaPorPieCubico','pieCubicoMinimo','divisorPieCubico','umbralImpuestos'] };
 if (!Number.isFinite(data.itbmsPorcentaje) || data.itbmsPorcentaje < 0 || data.itbmsPorcentaje > 1) return false;
 return Object.entries(campos).every(([k, keys]) => keys.every(x => Number.isFinite(data[k]?.[x]) && data[k][x] >= 0)) && data.maritimo.divisorPieCubico > 0;
}
