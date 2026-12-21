import { esFechaPasada } from '../utils/fecha.util';

export const CXC_ESTADOS_FILTRO = [
  { id: '1', nombre: 'Pendientes' },
  { id: '2', nombre: 'Vencidas' },
  { id: '3', nombre: 'Pagadas' },
] as const;

export interface CxcAbonoLinea {
  id: number;
  fecha: string | null;
  abonoId: number | null;
  abonoNumero: string | null;
  concepto: string | null;
  valor: number;
  esRetencion: boolean;
  esNotaCredito: boolean;
}

export interface Cxc {
  id: number;
  numero: string | number;
  fecha: string | null;
  vence: string | null;
  diasCredito: number | null;
  valor: number;
  saldo: number;
  concepto: string | null;
  informacion: string | null;
  clienteId: number;
  clienteNombre: string;
  estadoId: number;
  estadoCuenta: string;
  vencida: boolean;
  abonos: CxcAbonoLinea[];
}

export { padCxc } from './nota-credito.model';

export function padAbonoNumero(numero: number | string | null | undefined): string {
  if (numero === null || numero === undefined || numero === '') return '—';
  return 'A' + String(numero).padStart(6, '0');
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

function isVencida(api: Record<string, unknown>): boolean {
  if (api['vencida'] === true || api['vencida'] === 1 || api['vencida'] === '1') return true;
  if (api['vencida'] === false || api['vencida'] === 0 || api['vencida'] === '0') return false;
  const estadoId = num(api['estado_id']);
  const vence = api['vence'] as string | null;
  if (estadoId !== 1 || !vence) return false;
  return esFechaPasada(vence);
}

export function mapCxc(api: Record<string, unknown>): Cxc {
  const cliente = api['cliente'] as { id?: number; nombres?: string } | undefined;
  const abonosRaw = (api['abonos'] as Array<Record<string, unknown>> | undefined) ?? [];
  return {
    id: num(api['id']),
    numero: (api['numero'] as string | number) ?? '',
    fecha: (api['fecha'] as string) ?? null,
    vence: (api['vence'] as string) ?? null,
    diasCredito: api['dias_credito'] == null ? null : num(api['dias_credito']),
    valor: num(api['valor']),
    saldo: num(api['saldo']),
    concepto: (api['concepto'] as string) ?? null,
    informacion: (api['informacion'] as string) ?? null,
    clienteId: num(api['cliente_id'] ?? cliente?.id),
    clienteNombre: cliente?.nombres ?? '',
    estadoId: num(api['estado_id']),
    estadoCuenta: (api['estado_cuenta'] as string) ?? '',
    vencida: isVencida(api),
    abonos: abonosRaw.map((row) => {
      const abono = row['abono'] as Record<string, unknown> | undefined;
      return {
        id: num(row['id']),
        fecha: (abono?.['fecha'] as string) ?? null,
        abonoId: abono?.['id'] == null ? null : num(abono['id']),
        abonoNumero: abono?.['numero'] == null ? null : String(abono['numero']),
        concepto: (row['concepto'] as string) ?? (abono?.['concepto'] as string) ?? null,
        valor: num(row['valor']),
        esRetencion: flag(row['es_retencion']) || flag(abono?.['es_retencion']),
        esNotaCredito: flag(row['es_notacredito']) || flag(abono?.['es_notacredito']),
      };
    }),
  };
}
