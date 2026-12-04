import { CxcPendiente, mapCxcPendiente, padCxc } from './nota-credito.model';

export { padCxc };
export type { CxcPendiente };

export type AbonoTipo = 'abono' | 'retencion' | 'nota_credito';

export interface BancoOpcion {
  id: number;
  nombre: string;
  cuenta: string;
}

export interface AbonoDetalle {
  id: number;
  cuentaId: number;
  valor: number;
  esRetencion: boolean;
  cuentaNumero: number | string | null;
  cuentaConcepto: string;
  cuentaFecha: string | null;
}

export interface Abono {
  id: number;
  numero: number | string | null;
  fecha: string;
  valor: number;
  concepto: string;
  tipo: AbonoTipo;
  clienteId: number;
  clienteNombre: string;
  bancoId: number | null;
  bancoNombre: string;
  detalles: AbonoDetalle[];
}

export interface AbonoCreatePayload {
  cliente_id: number;
  banco_id: number;
  valor: number;
  fecha: string;
  detalles: { cuenta_id: number; valor: number }[];
}

export const ABONO_TIPOS: { id: string; nombre: string }[] = [
  { id: '', nombre: 'Todos' },
  { id: '1', nombre: 'Abonos' },
  { id: '2', nombre: 'Retenciones' },
  { id: '3', nombre: 'Notas de crédito' },
];

export function etiquetaTipoAbono(tipo: AbonoTipo): string {
  if (tipo === 'retencion') return 'Retención';
  if (tipo === 'nota_credito') return 'Nota de crédito';
  return 'Abono';
}

export function tipoAbonoDeFlags(api: {
  es_abono?: boolean | number | null;
  es_retencion?: boolean | number | null;
  es_notacredito?: boolean | number | null;
}): AbonoTipo {
  if (flag(api.es_retencion)) return 'retencion';
  if (flag(api.es_notacredito)) return 'nota_credito';
  return 'abono';
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

interface ApiAbono {
  id: number;
  numero?: number | string | null;
  fecha?: string;
  valor?: number;
  concepto?: string | null;
  cliente_id?: number;
  banco_id?: number | null;
  es_abono?: boolean | number | null;
  es_retencion?: boolean | number | null;
  es_notacredito?: boolean | number | null;
  cliente?: { id?: number; nombres?: string } | null;
  banco?: { id?: number; nombre?: string; cuenta?: string } | null;
  detalles?: Array<Record<string, unknown>>;
}

export function mapAbono(api: ApiAbono): Abono {
  const cliente = api.cliente;
  const banco = api.banco;
  return {
    id: api.id,
    numero: api.numero ?? null,
    fecha: api.fecha ?? '',
    valor: num(api.valor),
    concepto: api.concepto ?? '',
    tipo: tipoAbonoDeFlags(api),
    clienteId: api.cliente_id ?? cliente?.id ?? 0,
    clienteNombre: cliente?.nombres ?? '',
    bancoId: api.banco_id ?? banco?.id ?? null,
    bancoNombre: banco?.nombre ?? '',
    detalles: (api.detalles ?? []).map((d) => {
      const cuenta = d['cuenta'] as Record<string, unknown> | undefined;
      return {
        id: num(d['id']),
        cuentaId: num(d['cuenta_id']),
        valor: num(d['valor']),
        esRetencion: flag(d['es_retencion'] as boolean | number | null),
        cuentaNumero: (cuenta?.['numero'] as number | string | null) ?? null,
        cuentaConcepto: String(cuenta?.['concepto'] ?? ''),
        cuentaFecha: (cuenta?.['fecha'] as string) ?? null,
      };
    }),
  };
}

export function mapBanco(api: { id: number; nombre?: string; cuenta?: string; estado?: boolean | number }): BancoOpcion {
  return {
    id: api.id,
    nombre: api.nombre ?? '',
    cuenta: api.cuenta ?? '',
  };
}

export function mapCxcAbono(api: Record<string, unknown>): CxcPendiente {
  return mapCxcPendiente(api);
}
