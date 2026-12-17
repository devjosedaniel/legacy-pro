export type FacturaEstadoLista = 'pendiente' | 'generado' | 'anulado';

export interface FacturaListItem {
  id: number;
  fecha: string;
  numeroDocumento: string;
  clienteNombre: string;
  subtotal: number;
  iva: number;
  total: number;
  retencion: number | null;
  estado: FacturaEstadoLista;
  urlRide: string;
  activa: boolean;
}

export interface FacturaEstadisticas {
  diaria: number;
  mes: number;
}

export function etiquetaEstadoFactura(estado: FacturaEstadoLista): string {
  if (estado === 'anulado') return 'Anulado';
  if (estado === 'generado') return 'Generado';
  return 'Pendiente';
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

export interface ApiFacturaList {
  id: number;
  fecha?: string;
  numero_documento?: string | null;
  url_ride?: string | null;
  estado?: boolean | number;
  subtotal?: number | string;
  iva?: number | string;
  total?: number | string;
  cliente?: { nombres?: string };
  cuenta?: { retencion?: { valor?: number | string } | null };
}

export interface ApiFacturaEstadisticas {
  diaria?: number | string;
  mes?: number | string;
  stats?: Array<{ nombre?: string; valor?: number | string }>;
}

export function mapFacturaListItem(api: ApiFacturaList): FacturaListItem {
  const activa = flag(api.estado);
  const numero = String(api.numero_documento ?? '');
  const urlRide = String(api.url_ride ?? '');
  let estado: FacturaEstadoLista = 'pendiente';
  if (!activa) estado = 'anulado';
  else if (numero && urlRide) estado = 'generado';
  const retencionValor = api.cuenta?.retencion?.valor;

  return {
    id: Number(api.id),
    fecha: String(api.fecha ?? ''),
    numeroDocumento: numero,
    clienteNombre: String(api.cliente?.nombres ?? ''),
    subtotal: num(api.subtotal),
    iva: num(api.iva),
    total: num(api.total),
    retencion: retencionValor != null && retencionValor !== '' ? num(retencionValor) : null,
    estado,
    urlRide,
    activa,
  };
}

export const FACTURA_IVA = 15;

export function roundFactura(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface FacturaDetalle {
  id: number;
  productoId: number;
  productoNombre: string;
  descripcion: string;
  codigoAuxiliar: string;
  cantidad: number;
  precio: number;
  pctDescuento: number;
  descuento: number;
  pctIva: number;
  subtotal: number;
  iva: number;
  total: number;
}

export interface FacturaAdicional {
  id: number;
  nombre: string;
  valor: string;
}

export interface FacturaRetencion {
  concepto: string;
  valor: number;
  abonoId?: number;
}

export interface Factura {
  id: number;
  fecha: string;
  numeroDocumento: string;
  email: string;
  credito: number;
  pctIva: number;
  descuento: number;
  subtotalIva: number;
  subtotalIva0: number;
  subtotal: number;
  iva: number;
  total: number;
  clienteId: number;
  clienteNombre: string;
  urlRide: string;
  estado: FacturaEstadoLista;
  activa: boolean;
  cuentaId: number | null;
  retencion: FacturaRetencion | null;
  detalles: FacturaDetalle[];
  adicionales: FacturaAdicional[];
  guias: Array<{ id: number; numero: string }>;
  cotizaciones: Array<{ id: number; secuencia: string }>;
}

export interface FacturaCreatePayload {
  fecha: string;
  cliente_id: number;
  email: string;
  credito: number;
  pct_iva: number;
  descuento: number;
  iva: number;
  subtotal: number;
  subtotal_iva: number;
  subtotal_iva_0: number;
  total: number;
  detalles: Array<{
    producto_id: number;
    descripcion: string;
    codigo_auxiliar: string;
    cantidad: number;
    precio: number;
    pct_descuento: number;
    descuento: number;
    pct_iva: number;
    subtotal: number;
    iva: number;
    total: number;
  }>;
  adicionales: Array<{ nombre: string; valor: string }>;
  guias: Array<{ id: number }>;
  cotizaciones: Array<{ id: number }>;
}

export interface ProductoVentaItem {
  id: number;
  nombre: string;
  codigo: string;
  gravaIva: boolean;
}

export interface ApiProductoVenta {
  id: number;
  nombre?: string;
  codigo?: string;
  grava_iva?: boolean | number | string;
}

export function mapProductoVenta(api: ApiProductoVenta): ProductoVentaItem {
  return {
    id: Number(api.id),
    nombre: String(api.nombre ?? ''),
    codigo: String(api.codigo ?? ''),
    gravaIva: api.grava_iva === true || api.grava_iva === 1 || api.grava_iva === '1',
  };
}

function mapDetalle(api: Record<string, unknown>): FacturaDetalle {
  const producto = (api['producto'] ?? {}) as { nombre?: string };
  return {
    id: Number(api['id'] ?? 0),
    productoId: Number(api['producto_id'] ?? 0),
    productoNombre: String(producto.nombre ?? ''),
    descripcion: String(api['descripcion'] ?? ''),
    codigoAuxiliar: String(api['codigo_auxiliar'] ?? ''),
    cantidad: num(api['cantidad']),
    precio: num(api['precio']),
    pctDescuento: num(api['pct_descuento']),
    descuento: num(api['descuento']),
    pctIva: num(api['pct_iva']),
    subtotal: num(api['subtotal']),
    iva: num(api['iva']),
    total: num(api['total']),
  };
}

export function mapFactura(api: Record<string, unknown>): Factura {
  const cliente = (api['cliente'] ?? {}) as { nombres?: string };
  const cuenta = (api['cuenta'] ?? {}) as {
    id?: number;
    retencion?: { concepto?: string; valor?: number | string; abono_id?: number } | null;
  };
  const listItem = mapFacturaListItem(api as unknown as ApiFacturaList);
  const ret = cuenta.retencion;
  return {
    id: listItem.id,
    fecha: String(api['fecha'] ?? listItem.fecha),
    numeroDocumento: listItem.numeroDocumento,
    email: String(api['email'] ?? ''),
    credito: num(api['credito']),
    pctIva: num(api['pct_iva']) || FACTURA_IVA,
    descuento: num(api['descuento']),
    subtotalIva: num(api['subtotal_iva']),
    subtotalIva0: num(api['subtotal_iva_0']),
    subtotal: listItem.subtotal,
    iva: listItem.iva,
    total: listItem.total,
    clienteId: Number(api['cliente_id'] ?? 0),
    clienteNombre: listItem.clienteNombre || String(cliente.nombres ?? ''),
    urlRide: listItem.urlRide,
    estado: listItem.estado,
    activa: listItem.activa,
    cuentaId: cuenta.id != null ? Number(cuenta.id) : null,
    retencion:
      ret && ret.valor != null
        ? { concepto: String(ret.concepto ?? ''), valor: num(ret.valor), abonoId: ret.abono_id }
        : null,
    detalles: Array.isArray(api['detalles']) ? api['detalles'].map((d) => mapDetalle(d as Record<string, unknown>)) : [],
    adicionales: Array.isArray(api['adicionales'])
      ? api['adicionales'].map((a) => {
          const row = a as { id?: number; nombre?: string; valor?: string };
          return { id: Number(row.id ?? 0), nombre: String(row.nombre ?? ''), valor: String(row.valor ?? '') };
        })
      : [],
    guias: Array.isArray(api['guias'])
      ? api['guias'].map((g) => {
          const row = g as { id?: number; numero_documento?: string; secuencia?: string };
          return {
            id: Number(row.id ?? 0),
            numero: String(row.numero_documento || row.secuencia || row.id || ''),
          };
        })
      : [],
    cotizaciones: Array.isArray(api['cotizaciones'])
      ? api['cotizaciones'].map((c) => {
          const row = c as { id?: number; secuencia?: string };
          return { id: Number(row.id ?? 0), secuencia: String(row.secuencia ?? '') };
        })
      : [],
  };
}

export function mapFacturaEstadisticas(api: ApiFacturaEstadisticas): FacturaEstadisticas {
  const stats = api.stats ?? [];
  const byName = (nombre: string): number => {
    const row = stats.find((item) => (item.nombre ?? '').toLowerCase().includes(nombre));
    return row ? num(row.valor) : 0;
  };
  return {
    diaria: api.diaria != null ? num(api.diaria) : byName('día') || byName('dia'),
    mes: api.mes != null ? num(api.mes) : byName('mes'),
  };
}
