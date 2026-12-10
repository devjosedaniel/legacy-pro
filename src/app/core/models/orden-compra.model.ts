export const ORDEN_URGENCIAS = [
  { id: 1, nombre: 'Normal' },
  { id: 2, nombre: 'Urgente' },
  { id: 3, nombre: 'Emergente' },
] as const;

export const ORDEN_UNIDADES = ['UND', 'KG', 'M', 'M2', 'ROLLO', 'GAL', 'L', 'CJ', 'PAR', 'JUEGO'];

export type OrdenFlujo = 'borrador' | 'enviada' | 'parcial' | 'recibida' | 'anulada';

export const ORDEN_FLUJOS: Array<{ id: OrdenFlujo; nombre: string }> = [
  { id: 'borrador', nombre: 'Borrador' },
  { id: 'enviada', nombre: 'Enviada' },
  { id: 'parcial', nombre: 'Parcial' },
  { id: 'recibida', nombre: 'Recibida' },
  { id: 'anulada', nombre: 'Anulada' },
];

export function urgenciaNombre(id: number | null | undefined): string {
  const found = ORDEN_URGENCIAS.find((item) => item.id === id);
  return found ? found.nombre : '—';
}

export function padOrdenSecuencia(value: string | number | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  if (/^\d+$/.test(raw)) return raw.padStart(5, '0');
  return raw;
}

export interface OrdenCompraDetalle {
  id: number;
  descripcion: string;
  cantidad: number;
  unidad: string;
  precio: number;
  despachado: number;
}

export interface OrdenCompra {
  id: number;
  secuencia: string;
  fecha: string;
  fechaEntrega: string;
  proveedorId: number | null;
  proveedorNombre: string;
  proveedorEmail: string;
  observacion: string;
  urgencia: number;
  usarPrecios: boolean;
  anulado: boolean;
  despachado: boolean;
  enviado: boolean;
  fechaEnvio?: string;
  creadoNombre?: string;
  cantidadTotal: number;
  despachadoTotal: number;
  valorTotal: number;
  motivoAnula?: string;
  anuladoAt?: string;
  anuladoPorNombre?: string;
  detalles: OrdenCompraDetalle[];
}

export interface OrdenCompraFormData {
  proveedorId: number;
  fecha: string;
  fechaEntrega: string;
  urgencia: number;
  observacion: string;
  usarPrecios: boolean;
  detalles: Array<{
    id?: number;
    descripcion: string;
    cantidad: number;
    unidad: string;
    precio: number;
  }>;
}

export interface ApiOrdenDetalle {
  id?: number;
  descripcion?: string | null;
  cantidad?: number | string;
  unidad?: string | null;
  precio?: number | string | null;
  despachado?: number | string | null;
}

export interface ApiOrdenCompra {
  id: number;
  secuencia?: string | number;
  fecha?: string;
  fecha_entrega?: string | null;
  proveedor_id?: number | null;
  proveedor?: { id?: number; nombre?: string; email?: string | null } | null;
  observacion?: string | null;
  urgencia?: number | string;
  usar_precios?: boolean | number;
  anulado?: boolean | number;
  despachado?: boolean | number;
  enviado?: boolean | number;
  fechaenvio?: string | null;
  creado?: { nombre?: string; usuario?: string } | null;
  cantidad_total?: number | string;
  despachado_total?: number | string;
  valor_total?: number | string;
  motivo_anula?: string | null;
  anulado_at?: string | null;
  anulado_por?: { nombre?: string; usuario?: string } | null;
  detalles?: ApiOrdenDetalle[];
}

function asFlag(value: boolean | number | string | undefined | null): boolean {
  return value === true || value === 1 || value === '1';
}

function asDate(value: string | null | undefined): string {
  if (!value) return '';
  return String(value).slice(0, 10).replace(/\//g, '-');
}

export function mapOrdenDetalle(api: ApiOrdenDetalle): OrdenCompraDetalle {
  return {
    id: Number(api.id ?? 0),
    descripcion: api.descripcion ?? '',
    cantidad: Number(api.cantidad ?? 0),
    unidad: api.unidad ?? '',
    precio: Number(api.precio ?? 0),
    despachado: Number(api.despachado ?? 0),
  };
}

export function mapOrdenCompra(api: ApiOrdenCompra): OrdenCompra {
  const detalles = (api.detalles ?? []).map(mapOrdenDetalle);
  const cantidadTotal =
    api.cantidad_total !== undefined && api.cantidad_total !== null
      ? Number(api.cantidad_total)
      : detalles.reduce((sum, linea) => sum + linea.cantidad, 0);
  const despachadoTotal =
    api.despachado_total !== undefined && api.despachado_total !== null
      ? Number(api.despachado_total)
      : detalles.reduce((sum, linea) => sum + linea.despachado, 0);
  const valorTotal =
    api.valor_total !== undefined && api.valor_total !== null
      ? Number(api.valor_total)
      : detalles.reduce((sum, linea) => sum + linea.cantidad * linea.precio, 0);

  return {
    id: api.id,
    secuencia: String(api.secuencia ?? ''),
    fecha: asDate(api.fecha),
    fechaEntrega: asDate(api.fecha_entrega),
    proveedorId: api.proveedor_id ?? api.proveedor?.id ?? null,
    proveedorNombre: api.proveedor?.nombre ?? '',
    proveedorEmail: api.proveedor?.email ?? '',
    observacion: api.observacion ?? '',
    urgencia: Number(api.urgencia ?? 1) || 1,
    usarPrecios: asFlag(api.usar_precios),
    anulado: asFlag(api.anulado),
    despachado: asFlag(api.despachado),
    enviado: asFlag(api.enviado),
    fechaEnvio: api.fechaenvio ?? undefined,
    creadoNombre: api.creado?.nombre || api.creado?.usuario || '',
    cantidadTotal,
    despachadoTotal,
    valorTotal,
    motivoAnula: api.motivo_anula ?? undefined,
    anuladoAt: api.anulado_at ?? undefined,
    anuladoPorNombre: api.anulado_por?.nombre || api.anulado_por?.usuario || '',
    detalles,
  };
}

export function ordenFlujo(item: OrdenCompra): OrdenFlujo {
  if (item.anulado) return 'anulada';
  if (item.despachado) return 'recibida';
  if (item.despachadoTotal > 0 && item.despachadoTotal < item.cantidadTotal) return 'parcial';
  if (item.despachadoTotal > 0 && item.cantidadTotal > 0 && item.despachadoTotal >= item.cantidadTotal) {
    return 'recibida';
  }
  if (item.enviado) return 'enviada';
  return 'borrador';
}

export function ordenFlujoNombre(flujo: OrdenFlujo): string {
  const found = ORDEN_FLUJOS.find((item) => item.id === flujo);
  return found ? found.nombre : '—';
}

export function puedeEditarOrden(item: OrdenCompra): boolean {
  return !item.anulado && !item.enviado && !item.despachado;
}

export function parseProveedorEmails(raw: string | null | undefined): string[] {
  return String(raw ?? '')
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter((item) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item));
}
