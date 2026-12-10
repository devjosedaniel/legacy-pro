import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiOrdenCompra,
  OrdenCompra,
  OrdenCompraFormData,
  OrdenFlujo,
  mapOrdenCompra,
} from '../models/orden-compra.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class OrdenCompraService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/orden-compra`;

  list(params: {
    limite: number;
    pagina: number;
    busqueda?: string;
    proveedorId?: number | null;
    flujo?: OrdenFlujo | '';
    fechaDesde?: string;
    fechaHasta?: string;
  }): Observable<{ items: OrdenCompra[]; total: number }> {
    let httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina))
      .set('busqueda', params.busqueda ?? '');
    if (params.proveedorId) {
      httpParams = httpParams.set('proveedor_id', String(params.proveedorId));
    }
    if (params.flujo) {
      httpParams = httpParams.set('flujo', params.flujo);
    }
    if (params.fechaDesde) {
      httpParams = httpParams.set('fecha_desde', params.fechaDesde);
    }
    if (params.fechaHasta) {
      httpParams = httpParams.set('fecha_hasta', params.fechaHasta);
    }

    return this.http
      .get<{ ok: boolean; ordenes: ApiOrdenCompra[]; cantidad: number }>(this.baseUrl, { params: httpParams })
      .pipe(
        map((res) => ({
          items: (res.ordenes ?? []).map(mapOrdenCompra),
          total: Number(res.cantidad ?? 0),
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  getById(id: number): Observable<OrdenCompra> {
    return this.http.get<{ ok: boolean; orden: ApiOrdenCompra }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => mapOrdenCompra(res.orden)),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  create(data: OrdenCompraFormData): Observable<{ orden: OrdenCompra; mensaje: string }> {
    return this.http
      .post<{ ok: boolean; orden: ApiOrdenCompra; mensaje?: string }>(this.baseUrl, this.toPayload(data))
      .pipe(
        map((res) => ({
          orden: mapOrdenCompra(res.orden),
          mensaje: res.mensaje || 'Orden de compra agregada correctamente.',
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  update(id: number, data: OrdenCompraFormData): Observable<{ orden: OrdenCompra; mensaje: string }> {
    return this.http
      .put<{ ok: boolean; orden: ApiOrdenCompra; mensaje?: string }>(`${this.baseUrl}/${id}`, this.toPayload(data))
      .pipe(
        map((res) => ({
          orden: mapOrdenCompra(res.orden),
          mensaje: res.mensaje || 'Orden de compra actualizada.',
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  updateDespacho(id: number, despachos: Array<{ id: number; cantidad: number }>): Observable<string> {
    return this.http
      .put<{ ok: boolean; mensaje?: string }>(`${this.baseUrl}/${id}`, { despachos })
      .pipe(
        map((res) => res.mensaje || 'Se actualizó el despacho.'),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  marcarDespachada(id: number): Observable<string> {
    return this.http.get<{ ok: boolean; mensaje?: string }>(`${this.baseUrl}/${id}/despachado`).pipe(
      map((res) => res.mensaje || 'Orden de compra despachada.'),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  anular(id: number, motivo: string): Observable<string> {
    return this.http
      .post<{ ok: boolean; mensaje?: string }>(`${this.baseUrl}/${id}/anular`, { motivo })
      .pipe(
        map((res) => res.mensaje || 'Orden de compra anulada.'),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  downloadReporte(
    formato: 'pdf' | 'excel',
    params: {
      fechaDesde: string;
      fechaHasta: string;
      busqueda?: string;
      proveedorId?: number | null;
      flujo?: OrdenFlujo | '';
    },
  ): Observable<Blob> {
    let httpParams = new HttpParams()
      .set('fecha_desde', params.fechaDesde)
      .set('fecha_hasta', params.fechaHasta)
      .set('busqueda', params.busqueda ?? '');
    if (params.proveedorId) {
      httpParams = httpParams.set('proveedor_id', String(params.proveedorId));
    }
    if (params.flujo) {
      httpParams = httpParams.set('flujo', params.flujo);
    }
    return this.http
      .get(`${this.baseUrl}/reporte/${formato}`, {
        params: httpParams,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((res) => {
          const blob = res.body;
          if (!blob || blob.size === 0) {
            throw new Error('El archivo está vacío.');
          }
          const type = blob.type || res.headers.get('Content-Type') || '';
          if (type.includes('application/json')) {
            throw new Error('No se pudo generar el reporte.');
          }
          return blob;
        }),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
            return from(error.error.text()).pipe(
              switchMap((text) => {
                try {
                  const body = JSON.parse(text) as { mensaje?: string };
                  return throwError(() => new Error(body.mensaje || 'No se pudo generar el reporte.'));
                } catch {
                  return throwError(() => new Error(extractApiError(error)));
                }
              }),
            );
          }
          return throwError(() => new Error(extractApiError(error)));
        }),
      );
  }

  enviarEmail(id: number, extra = ''): Observable<string> {
    return this.http
      .post<{ ok: boolean; mensaje?: string }>(`${this.baseUrl}/${id}/email`, { extra: extra.trim() || null })
      .pipe(
        map((res) => res.mensaje || 'Orden enviada al correo del proveedor.'),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  downloadPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/pdf`, { responseType: 'blob', observe: 'response' }).pipe(
      map((res) => {
        const blob = res.body;
        if (!blob || blob.size === 0) {
          throw new Error('El PDF está vacío.');
        }
        return blob;
      }),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
          return from(error.error.text()).pipe(
            switchMap((text) => {
              try {
                const body = JSON.parse(text) as { mensaje?: string };
                return throwError(() => new Error(body.mensaje || 'No se pudo generar el PDF.'));
              } catch {
                return throwError(() => new Error(extractApiError(error)));
              }
            }),
          );
        }
        return throwError(() => new Error(extractApiError(error)));
      }),
    );
  }

  private toPayload(data: OrdenCompraFormData) {
    return {
      proveedor_id: data.proveedorId,
      fecha: data.fecha,
      fecha_entrega: data.fechaEntrega || data.fecha,
      urgencia: data.urgencia,
      observacion: data.observacion || null,
      usar_precios: data.usarPrecios ? 1 : 0,
      detalles: data.detalles.map((linea) => ({
        id: linea.id || undefined,
        descripcion: linea.descripcion,
        cantidad: linea.cantidad,
        unidad: linea.unidad,
        precio: linea.precio,
      })),
    };
  }
}
