import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Cxp,
  CxpAplicacion,
  CxpTransferenciaDisponible,
  FacturaCompra,
  FacturaCompraLinea,
  FacturaCompraPreparacion,
} from '../models/factura-compra.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class FacturaCompraService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/compra/factura`;
  private readonly cxpUrl = `${environment.apiUrl}/cxp`;

  list(params: { limite: number; pagina: number; busqueda?: string }): Observable<{ items: FacturaCompra[]; total: number }> {
    const httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina))
      .set('busqueda', params.busqueda ?? '');
    return this.http.get<{ facturas?: unknown[]; cantidad?: number }>(this.baseUrl, { params: httpParams }).pipe(
      map((res) => ({
        items: (res.facturas ?? []).map((item) => this.mapFactura(item)),
        total: Number(res.cantidad ?? 0),
      })),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  preparar(sriId: number): Observable<FacturaCompraPreparacion> {
    const params = new HttpParams().set('sri_recibido_id', String(sriId));
    return this.http.get<Record<string, unknown>>(`${this.baseUrl}/preparar`, { params }).pipe(
      map((res) => {
        const comprobante = (res['comprobante'] ?? {}) as Record<string, unknown>;
        const proveedor = (res['proveedor'] ?? null) as Record<string, unknown> | null;
        return {
          yaRegistrada: Boolean(res['ya_registrada']),
          facturaId: res['factura_id'] ? Number(res['factura_id']) : null,
          numero: String(comprobante['numero'] ?? ''),
          fecha: String(comprobante['fecha'] ?? '').slice(0, 10),
          ruc: String(comprobante['ruc'] ?? ''),
          razonSocial: String(comprobante['razon_social'] ?? ''),
          subtotal: Number(comprobante['subtotal'] ?? 0),
          iva: Number(comprobante['iva'] ?? 0),
          total: Number(comprobante['total'] ?? 0),
          proveedorId: proveedor ? Number(proveedor['id']) : null,
          proveedorNombre: proveedor ? String(proveedor['nombre'] ?? '') : '',
          lineas: this.mapLineas(res['lineas']),
        };
      }),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  crear(payload: Record<string, unknown>): Observable<{ mensaje: string; factura: FacturaCompra }> {
    return this.http.post<{ mensaje?: string; factura: unknown }>(this.baseUrl, payload).pipe(
      map((res) => ({
        mensaje: res.mensaje || 'Factura de compra registrada.',
        factura: this.mapFactura(res.factura),
      })),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  get(id: number): Observable<FacturaCompra> {
    return this.http.get<{ factura: unknown }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => this.mapFactura(res.factura)),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  anular(id: number): Observable<string> {
    return this.http.post<{ mensaje?: string }>(`${this.baseUrl}/${id}/anular`, {}).pipe(
      map((res) => res.mensaje || 'Factura de compra anulada.'),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  aplicarNotaCredito(sriId: number, cxpId: number): Observable<string> {
    return this.http
      .post<{ mensaje?: string }>(`${this.baseUrl}/nota-credito`, {
        sri_recibido_id: sriId,
        cxp_id: cxpId,
      })
      .pipe(
        map((res) => res.mensaje || 'Nota de crédito aplicada.'),
        catchError((error) => throwError(() => new Error(extractApiError(error)))),
      );
  }

  listCxp(params: {
    limite: number;
    pagina: number;
    estadoId?: string;
    proveedorId?: number | null;
  }): Observable<{ items: Cxp[]; total: number; saldos: number; vencido: number }> {
    let httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina));
    if (params.estadoId) httpParams = httpParams.set('estado_id', params.estadoId);
    if (params.proveedorId) httpParams = httpParams.set('proveedor_id', String(params.proveedorId));
    return this.http
      .get<{ cxp?: unknown[]; cantidad?: number; saldos?: number; vencido?: number }>(this.cxpUrl, { params: httpParams })
      .pipe(
        map((res) => ({
          items: (res.cxp ?? []).map((item) => this.mapCxp(item)),
          total: Number(res.cantidad ?? 0),
          saldos: Number(res.saldos ?? 0),
          vencido: Number(res.vencido ?? 0),
        })),
        catchError((error) => throwError(() => new Error(extractApiError(error)))),
      );
  }

  getCxp(id: number): Observable<{ cuenta: Cxp; aplicaciones: CxpAplicacion[]; transferencias: CxpTransferenciaDisponible[] }> {
    return this.http
      .get<{ cxp: unknown; transferencias?: unknown[] }>(`${this.cxpUrl}/${id}`)
      .pipe(
        map((res) => {
          const raw = (res.cxp ?? {}) as Record<string, unknown>;
          const aplicaciones = Array.isArray(raw['aplicaciones']) ? raw['aplicaciones'] : [];
          return {
            cuenta: this.mapCxp(raw),
            aplicaciones: aplicaciones.map((item) => this.mapAplicacion(item)),
            transferencias: (res.transferencias ?? []).map((item) => {
              const row = item as Record<string, unknown>;
              return {
                id: Number(row['id']),
                numero: String(row['numero'] ?? ''),
                fecha: String(row['fecha'] ?? '').slice(0, 10),
                tipoLabel: String(row['tipo_label'] ?? ''),
                saldo: Number(row['saldo'] ?? 0),
              };
            }),
          };
        }),
        catchError((error) => throwError(() => new Error(extractApiError(error)))),
      );
  }

  aplicar(cxpId: number, transferenciaId: number, valor: number): Observable<string> {
    return this.http
      .post<{ mensaje?: string }>(`${this.cxpUrl}/${cxpId}/aplicar`, {
        transferencia_id: transferenciaId,
        valor,
      })
      .pipe(
        map((res) => res.mensaje || 'Pago aplicado.'),
        catchError((error) => throwError(() => new Error(extractApiError(error)))),
      );
  }

  revertir(aplicacionId: number): Observable<string> {
    return this.http.post<{ mensaje?: string }>(`${this.cxpUrl}/aplicacion/${aplicacionId}/revertir`, {}).pipe(
      map((res) => res.mensaje || 'Aplicación revertida.'),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  private mapFactura(raw: unknown): FacturaCompra {
    const item = (raw ?? {}) as Record<string, unknown>;
    const proveedor = (item['proveedor'] ?? {}) as Record<string, unknown>;
    const cuenta = (item['cuenta'] ?? null) as Record<string, unknown> | null;
    return {
      id: Number(item['id']),
      sriRecibidoId: item['sri_recibido_id'] ? Number(item['sri_recibido_id']) : null,
      proveedorId: Number(item['proveedor_id']),
      proveedorNombre: String(proveedor['nombre'] ?? ''),
      numero: String(item['numero'] ?? ''),
      fecha: String(item['fecha'] ?? '').slice(0, 10),
      vence: String(item['vence'] ?? '').slice(0, 10),
      subtotal: Number(item['subtotal'] ?? 0),
      iva: Number(item['iva'] ?? 0),
      total: Number(item['total'] ?? 0),
      observacion: String(item['observacion'] ?? ''),
      activa: item['estado'] !== false && item['estado'] !== 0,
      saldo: cuenta ? Number(cuenta['saldo'] ?? 0) : 0,
      estadoCuenta: cuenta ? String(cuenta['estado_cuenta'] ?? '') : '',
      cuentaId: cuenta ? Number(cuenta['id']) : null,
      detalles: this.mapLineas(item['detalles']),
    };
  }

  private mapCxp(raw: unknown): Cxp {
    const item = (raw ?? {}) as Record<string, unknown>;
    const proveedor = (item['proveedor'] ?? {}) as Record<string, unknown>;
    return {
      id: Number(item['id']),
      facturaCompraId: Number(item['factura_compra_id']),
      proveedorId: Number(item['proveedor_id']),
      proveedorNombre: String(proveedor['nombre'] ?? ''),
      numero: String(item['numero'] ?? ''),
      fecha: String(item['fecha'] ?? '').slice(0, 10),
      vence: String(item['vence'] ?? '').slice(0, 10),
      total: Number(item['total'] ?? 0),
      saldo: Number(item['saldo'] ?? 0),
      estadoId: Number(item['estado_id'] ?? 1),
      estadoCuenta: String(item['estado_cuenta'] ?? ''),
    };
  }

  private mapAplicacion(raw: unknown): CxpAplicacion {
    const item = (raw ?? {}) as Record<string, unknown>;
    const transferencia = (item['transferencia'] ?? null) as Record<string, unknown> | null;
    const recibido = (item['recibido'] ?? null) as Record<string, unknown> | null;
    return {
      id: Number(item['id']),
      tipo: String(item['tipo'] ?? ''),
      valor: Number(item['valor'] ?? 0),
      activa: item['estado'] !== false && item['estado'] !== 0,
      observacion: String(item['observacion'] ?? ''),
      transferenciaNumero: transferencia ? String(transferencia['numero'] ?? '') : '',
      notaNumero: recibido ? String(recibido['numero'] ?? '') : '',
    };
  }

  private mapLineas(raw: unknown): FacturaCompraLinea[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((linea) => {
      const item = linea as Record<string, unknown>;
      return {
        descripcion: String(item['descripcion'] ?? ''),
        cantidad: item['cantidad'] == null ? null : Number(item['cantidad']),
        precio: item['precio'] == null && item['precio_unitario'] == null ? null : Number(item['precio'] ?? item['precio_unitario']),
        subtotal: Number(item['subtotal'] ?? 0),
        iva: Number(item['iva'] ?? 0),
      };
    });
  }
}
