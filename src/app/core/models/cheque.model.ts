export type ChequeTipo = 'recibido' | 'emitido';
export type ChequeEstado = 'cartera' | 'depositado' | 'cobrado' | 'protestado' | 'endosado' | 'anulado';
export type ChequeAlerta = 'vencido' | 'hoy' | 'proximo' | null;

export interface Cheque {
  id: number;
  tipo: ChequeTipo;
  tipoLabel: string;
  numero: string;
  bancoEmisor: string;
  bancoId: number | null;
  bancoNombre: string;
  bancoCuenta: string;
  clienteId: number | null;
  clienteNombre: string;
  proveedorId: number | null;
  proveedorNombre: string;
  girador: string;
  beneficiario: string;
  contraparte: string;
  valor: number;
  fechaEmision: string;
  fechaCobro: string;
  fechaDeposito: string | null;
  fechaCobrado: string | null;
  estado: ChequeEstado;
  estadoLabel: string;
  referencia: string;
  observacion: string;
  motivoEstado: string;
  diasParaCobro: number | null;
  alerta: ChequeAlerta;
}

export interface ChequeTotales {
  cantidad: number;
  valor: number;
}

export interface ChequeResumen {
  cartera: ChequeTotales;
  vencidos: ChequeTotales;
  hoy: ChequeTotales;
  depositados: ChequeTotales;
}

export interface ChequeAvisos {
  hoy: string;
  resumen: ChequeResumen & {
    proximos3: ChequeTotales;
    proximos7: ChequeTotales;
  };
  vencidos: Cheque[];
  paraHoy: Cheque[];
  proximos: Cheque[];
}

export interface ChequeFormPayload {
  tipo: ChequeTipo;
  numero: string;
  banco_emisor: string;
  banco_id?: number | null;
  cliente_id?: number | null;
  proveedor_id?: number | null;
  girador?: string | null;
  beneficiario?: string | null;
  valor: number;
  fecha_emision: string;
  fecha_cobro: string;
  referencia?: string | null;
  observacion?: string | null;
}

export const CHEQUE_TIPOS: { id: string; nombre: string }[] = [
  { id: '', nombre: 'Todos' },
  { id: 'recibido', nombre: 'Recibidos' },
  { id: 'emitido', nombre: 'Emitidos' },
];

export const CHEQUE_ESTADOS: { id: string; nombre: string }[] = [
  { id: '', nombre: 'Todos' },
  { id: 'cartera', nombre: 'En cartera' },
  { id: 'depositado', nombre: 'Depositados' },
  { id: 'cobrado', nombre: 'Cobrados' },
  { id: 'protestado', nombre: 'Protestados' },
  { id: 'endosado', nombre: 'Endosados' },
  { id: 'anulado', nombre: 'Anulados' },
];

export function etiquetaEstadoCheque(estado: ChequeEstado): string {
  const found = CHEQUE_ESTADOS.find((item) => item.id === estado);
  return found?.nombre ?? estado;
}

export function etiquetaAlertaCheque(cheque: Cheque): string {
  if (cheque.estado !== 'cartera' || cheque.diasParaCobro == null) return '';
  if (cheque.diasParaCobro < 0) {
    const dias = Math.abs(cheque.diasParaCobro);
    return dias === 1 ? 'Venció ayer' : `Venció hace ${dias} días`;
  }
  if (cheque.diasParaCobro === 0) {
    return cheque.tipo === 'recibido' ? 'Depositar hoy' : 'Cubrir hoy';
  }
  if (cheque.diasParaCobro === 1) return 'Mañana';
  return `En ${cheque.diasParaCobro} días`;
}

interface ApiTotales {
  cantidad?: number;
  valor?: number;
}

interface ApiCheque {
  id: number;
  tipo?: string;
  tipo_label?: string;
  numero?: string;
  banco_emisor?: string;
  banco_id?: number | null;
  cliente_id?: number | null;
  proveedor_id?: number | null;
  girador?: string | null;
  beneficiario?: string | null;
  contraparte?: string | null;
  valor?: number | string;
  fecha_emision?: string;
  fecha_cobro?: string;
  fecha_deposito?: string | null;
  fecha_cobrado?: string | null;
  estado?: string;
  estado_label?: string;
  referencia?: string | null;
  observacion?: string | null;
  motivo_estado?: string | null;
  dias_para_cobro?: number | null;
  alerta?: string | null;
  cliente?: { id?: number; nombres?: string } | null;
  proveedor?: { id?: number; nombre?: string } | null;
  banco?: { id?: number; nombre?: string; cuenta?: string } | null;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function asTipo(value: unknown): ChequeTipo {
  return value === 'emitido' ? 'emitido' : 'recibido';
}

function asEstado(value: unknown): ChequeEstado {
  const estado = String(value ?? 'cartera');
  if (
    estado === 'depositado' ||
    estado === 'cobrado' ||
    estado === 'protestado' ||
    estado === 'endosado' ||
    estado === 'anulado'
  ) {
    return estado;
  }
  return 'cartera';
}

function asAlerta(value: unknown): ChequeAlerta {
  if (value === 'vencido' || value === 'hoy' || value === 'proximo') return value;
  return null;
}

export function mapCheque(api: ApiCheque): Cheque {
  const tipo = asTipo(api.tipo);
  const clienteNombre = api.cliente?.nombres ?? '';
  const proveedorNombre = api.proveedor?.nombre ?? '';
  const contraparte =
    api.contraparte ||
    (tipo === 'emitido' ? proveedorNombre || api.beneficiario || '' : clienteNombre || api.girador || '');

  return {
    id: api.id,
    tipo,
    tipoLabel: api.tipo_label || (tipo === 'emitido' ? 'Emitido' : 'Recibido'),
    numero: api.numero ?? '',
    bancoEmisor: api.banco_emisor ?? '',
    bancoId: api.banco_id ?? api.banco?.id ?? null,
    bancoNombre: api.banco?.nombre ?? '',
    bancoCuenta: api.banco?.cuenta ?? '',
    clienteId: api.cliente_id ?? api.cliente?.id ?? null,
    clienteNombre,
    proveedorId: api.proveedor_id ?? api.proveedor?.id ?? null,
    proveedorNombre,
    girador: api.girador ?? '',
    beneficiario: api.beneficiario ?? '',
    contraparte,
    valor: num(api.valor),
    fechaEmision: api.fecha_emision ?? '',
    fechaCobro: api.fecha_cobro ?? '',
    fechaDeposito: api.fecha_deposito ?? null,
    fechaCobrado: api.fecha_cobrado ?? null,
    estado: asEstado(api.estado),
    estadoLabel: api.estado_label || etiquetaEstadoCheque(asEstado(api.estado)),
    referencia: api.referencia ?? '',
    observacion: api.observacion ?? '',
    motivoEstado: api.motivo_estado ?? '',
    diasParaCobro: api.dias_para_cobro == null ? null : Number(api.dias_para_cobro),
    alerta: asAlerta(api.alerta),
  };
}

export function mapTotales(api?: ApiTotales | null): ChequeTotales {
  return {
    cantidad: num(api?.cantidad),
    valor: num(api?.valor),
  };
}

export function mapResumen(api?: {
  cartera?: ApiTotales;
  vencidos?: ApiTotales;
  hoy?: ApiTotales;
  depositados?: ApiTotales;
} | null): ChequeResumen {
  return {
    cartera: mapTotales(api?.cartera),
    vencidos: mapTotales(api?.vencidos),
    hoy: mapTotales(api?.hoy),
    depositados: mapTotales(api?.depositados),
  };
}
