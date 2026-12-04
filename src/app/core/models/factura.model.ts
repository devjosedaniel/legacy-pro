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
