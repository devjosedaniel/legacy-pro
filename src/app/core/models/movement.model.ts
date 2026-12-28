import { ProductCategorySlug } from './category.model';

export type MovementEstadoFiltro = 'activos' | 'anulados';

export type MovementDirection = 'subida' | 'bajada';

export type MovementType =
  | 'entrada_compra'
  | 'salida_uso'
  | 'entrada_consignacion'
  | 'entrada_cliente'
  | 'devolucion_consignacion'
  | 'devolucion_proveedor'
  | 'devolucion_cliente'
  | 'compra_consignacion'
  | 'ajuste_entrada'
  | 'ajuste_salida';

export type StockTipo = 'propio' | 'consignacion' | 'cliente';

export interface Movement {
  id: string;
  numero: string;
  grupoId?: string;
  ingresoNumero?: string;
  activo: boolean;
  puedeAnular: boolean;
  anuladoAt?: string;
  anuladoPor?: string;
  direccion: MovementDirection;
  tipo: MovementType;
  productId: string;
  categorySlug: ProductCategorySlug;
  cantidad: number;
  stockTipo: StockTipo;
  proveedorId?: string;
  proveedor?: string;
  numeroLote: string;
  fechaIngreso: string;
  fechaExpiracion?: string;
  documentoRef?: string;
  motivo?: string;
  clienteTrabajo?: string;
  notas?: string;
  usuario: string;
  fechaRegistro: string;
  stockTotalDespues?: number | null;
  stockPropioDespues?: number | null;
  stockConsignacionDespues?: number | null;
  stockClienteDespues?: number | null;
  materialKardex?: 'plancha' | 'retazo' | null;
  productNombre?: string;
  productAncho?: number;
  productAlto?: number;
  produccionGrupoId?: string;
  retazosOrigen?: {
    id: string;
    codigo: string;
    ancho: number;
    alto: number;
    estado: string;
  }[];
}

export interface LoteStock {
  productId: string;
  numeroLote: string;
  fechaIngreso: string;
  fechaExpiracion?: string;
  stockTipo: StockTipo;
  proveedorId?: string;
  proveedor?: string;
  cantidad: number;
  loteId?: number;
}

export interface ConsignacionStock {
  proveedor: string;
  cantidad: number;
}

export interface ProductStock {
  productId: string;
  propio: number;
  consignacion: ConsignacionStock[];
  cliente: number;
  total: number;
  lotes: LoteStock[];
}

export interface MovementLineFormData {
  productId: string;
  cantidad: number;
  numeroLote: string;
  fechaExpiracion?: string;
}

export interface BatchMovementFormData {
  tipo: MovementType;
  proveedorId: string;
  fechaIngreso?: string;
  fechaExpiracion?: string;
  documentoRef?: string;
  motivo?: string;
  notas?: string;
  lineas: MovementLineFormData[];
}

export interface MovementFormData {
  direccion: MovementDirection;
  tipo: MovementType;
  productId: string;
  cantidad: number;
  numeroLote: string;
  loteId?: number;
  fechaIngreso?: string;
  fechaExpiracion?: string;
  proveedorId?: string;
  proveedor?: string;
  documentoRef?: string;
  motivo?: string;
  clienteTrabajo?: string;
  notas?: string;
  retazoAncho?: number;
  retazoAlto?: number;
  retazoNotas?: string;
}

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  entrada_compra: 'Entrada por compra',
  salida_uso: 'Salida por uso',
  entrada_consignacion: 'Entrada en consignación',
  entrada_cliente: 'Entrada planchas del cliente',
  devolucion_consignacion: 'Devolución de consignación',
  devolucion_proveedor: 'Devolución a proveedor',
  devolucion_cliente: 'Devolución planchas del cliente',
  compra_consignacion: 'Compra de consignación',
  ajuste_entrada: 'Ajuste positivo',
  ajuste_salida: 'Ajuste negativo',
};

export const MOVEMENT_DIRECTION: Record<MovementType, MovementDirection> = {
  entrada_compra: 'subida',
  entrada_consignacion: 'subida',
  entrada_cliente: 'subida',
  ajuste_entrada: 'subida',
  salida_uso: 'bajada',
  devolucion_consignacion: 'bajada',
  devolucion_proveedor: 'bajada',
  devolucion_cliente: 'bajada',
  compra_consignacion: 'bajada',
  ajuste_salida: 'bajada',
};

export const TIPOS_SUBIDA: MovementType[] = [
  'entrada_compra',
  'entrada_consignacion',
  'entrada_cliente',
  'ajuste_entrada',
];

export const TIPOS_BAJADA: MovementType[] = [
  'salida_uso',
  'devolucion_proveedor',
  'devolucion_consignacion',
  'devolucion_cliente',
  'compra_consignacion',
  'ajuste_salida',
];

export const STOCK_TIPO_BY_TYPE: Record<MovementType, StockTipo> = {
  entrada_compra: 'propio',
  ajuste_entrada: 'propio',
  entrada_consignacion: 'consignacion',
  entrada_cliente: 'cliente',
  salida_uso: 'propio',
  ajuste_salida: 'propio',
  devolucion_proveedor: 'propio',
  devolucion_consignacion: 'consignacion',
  devolucion_cliente: 'cliente',
  compra_consignacion: 'consignacion',
};

export function requiresProveedor(tipo: MovementType): boolean {
  return (
    tipo === 'entrada_consignacion' ||
    tipo === 'devolucion_consignacion' ||
    tipo === 'devolucion_proveedor' ||
    tipo === 'compra_consignacion'
  );
}

/** Tipos que generan nota de devolución para entregar al proveedor o cliente. */
export const TIPOS_DEVOLUCION_PDF: MovementType[] = [
  'devolucion_consignacion',
  'devolucion_proveedor',
  'devolucion_cliente',
  'ajuste_salida',
];

export function isDevolucionPdfTipo(tipo: MovementType): boolean {
  return TIPOS_DEVOLUCION_PDF.includes(tipo);
}

export function requiresFechaIngreso(direccion: MovementDirection): boolean {
  return direccion === 'subida';
}

export function loteKey(lote: Pick<LoteStock, 'numeroLote' | 'stockTipo' | 'proveedor'>): string {
  return `${lote.numeroLote}|${lote.stockTipo}|${lote.proveedor ?? ''}`;
}

/** Anulación real: inactivo en BD y con fecha de anulación registrada. */
export function isMovimientoAnulado(
  movement: Pick<Movement, 'activo' | 'anuladoAt'>,
): boolean {
  return !movement.activo && !!movement.anuladoAt;
}
