export interface FacturaCompraLinea {
  descripcion: string;
  cantidad: number | null;
  precio: number | null;
  subtotal: number;
  iva: number;
}

export interface FacturaCompra {
  id: number;
  sriRecibidoId: number | null;
  proveedorId: number;
  proveedorNombre: string;
  numero: string;
  fecha: string;
  vence: string;
  subtotal: number;
  iva: number;
  total: number;
  observacion: string;
  activa: boolean;
  saldo: number;
  estadoCuenta: string;
  cuentaId: number | null;
  detalles: FacturaCompraLinea[];
}

export interface FacturaCompraPreparacion {
  yaRegistrada: boolean;
  facturaId: number | null;
  numero: string;
  fecha: string;
  ruc: string;
  razonSocial: string;
  subtotal: number;
  iva: number;
  total: number;
  proveedorId: number | null;
  proveedorNombre: string;
  lineas: FacturaCompraLinea[];
}

export interface Cxp {
  id: number;
  facturaCompraId: number;
  proveedorId: number;
  proveedorNombre: string;
  numero: string;
  fecha: string;
  vence: string;
  total: number;
  saldo: number;
  estadoId: number;
  estadoCuenta: string;
}

export interface CxpAplicacion {
  id: number;
  tipo: string;
  valor: number;
  activa: boolean;
  observacion: string;
  transferenciaNumero: string;
  notaNumero: string;
}

export interface CxpTransferenciaDisponible {
  id: number;
  numero: string;
  fecha: string;
  tipoLabel: string;
  saldo: number;
}
