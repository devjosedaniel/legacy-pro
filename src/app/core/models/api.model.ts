import { ProductCategorySlug } from './category.model';
import { MovementDirection, MovementType, StockTipo } from './movement.model';

export interface ApiCategoria {
  id: number;
  slug: ProductCategorySlug;
  nombre: string;
  descripcion: string | null;
  icono: string | null;
  activo: boolean;
}

export interface ApiProducto {
  id: number;
  categoria_id: number;
  nombre: string;
  sku: string | null;
  stock_minimo: number;
  unidad: string;
  notas: string | null;
  marca_id: number | null;
  calibre_id: number | null;
  ancho: number | null;
  alto: number | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
  categoria?: ApiCategoria;
  calibre?: { id: number; nombre: string };
  marca?: { id: number; nombre: string; categoria_id: number };
  stock?: ApiStock;
}

export interface ApiLoteStock {
  productId: string;
  numeroLote: string;
  fechaIngreso: string;
  fechaExpiracion?: string;
  stockTipo: StockTipo;
  proveedor?: string;
  proveedorId?: string | null;
  cantidad: number;
  loteId?: number;
}

export interface ApiStock {
  productId: string;
  propio: number;
  consignacion: { proveedor: string; cantidad: number }[];
  cliente?: number;
  total: number;
  lotes: ApiLoteStock[];
}

export interface ApiMovimiento {
  id: number;
  numero: string;
  grupo_id?: string | null;
  ingreso_numero?: string | null;
  producto_id: number;
  tipo: MovementType;
  direccion: MovementDirection;
  cantidad: number;
  stock_tipo: StockTipo;
  numero_lote: string;
  fecha_ingreso: string | null;
  fecha_expiracion?: string | null;
  proveedor: string | null;
  proveedor_id?: number | null;
  proveedor_entidad?: { id: number; nombre: string } | null;
  documento_ref: string | null;
  motivo: string | null;
  cliente_trabajo: string | null;
  notas: string | null;
  created_at: string;
  estado?: boolean;
  puede_anular?: boolean;
  anulado_at?: string | null;
  anulado_por?: { id: number; nombre: string | null; usuario: string } | null;
  producto?: ApiProducto;
  creado_por?: { id: number; nombre: string | null; usuario: string };
  retazos_origen?: ApiRetazo[];
  stock_total_despues?: number | null;
  stock_propio_despues?: number | null;
  stock_consignacion_despues?: number | null;
  stock_cliente_despues?: number | null;
  material_kardex?: 'plancha' | 'retazo' | null;
  grupo_produccion?: { id: number } | null;
}

export interface ApiPerfil {
  id: number;
  nombre: string;
  directorios?: string | string[] | null;
  correotrabajos?: boolean | number | null;
  estado?: boolean | number;
}

export interface ApiUsuario {
  id: number;
  usuario: string;
  nombre: string | null;
  email: string | null;
  rol: string;
  perfil_id?: number | null;
  empresa_id?: number | null;
  mensajeria?: boolean | number | null;
  ultima_conexion?: string | null;
  directorios?: Array<string | number> | string | null;
  perfil?: ApiPerfil | null;
}

export interface AuthResponse {
  token: string;
  usuario: ApiUsuario;
  exp: number;
}

export interface ApiErrorBody {
  ok?: boolean;
  mensaje?: string;
  message?: string;
}

export interface ApiRetazo {
  id: number;
  producto_id: number;
  movimiento_origen_id: number | null;
  lote_origen_id: number | null;
  codigo: string;
  ancho: number;
  alto: number;
  origen: string;
  estado: string;
  notas: string | null;
  created_at: string;
  updated_at?: string;
  producto?: ApiProducto;
  lote_origen?: { id: number; numero_lote: string };
  creado_por?: { id: number; nombre: string | null; usuario: string };
  movimiento_origen?: {
    id: number;
    numero: string;
    tipo?: MovementType;
    direccion?: MovementDirection;
    cantidad?: number;
    stock_tipo?: StockTipo;
    proveedor?: string | null;
    numero_lote?: string;
    created_at?: string;
  };
}

export interface ApiRetazoHistorialEvento {
  retazo_id: number;
  codigo: string;
  producto_id: number;
  producto?: ApiProducto;
  ancho: number;
  alto: number;
  origen: string;
  evento: 'creacion' | 'consumo';
  direccion: MovementDirection;
  fecha: string;
  usuario?: { id: number; nombre: string | null; usuario: string } | null;
  movimiento_origen?: { id: number; numero: string } | null;
  lote_origen?: { id: number; numero_lote: string } | null;
}
