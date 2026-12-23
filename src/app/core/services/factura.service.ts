import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiFacturaEstadisticas,
  ApiFacturaList,
  Factura,
  FacturaCreatePayload,
  FacturaMesSerie,
  FacturaEstadisticas,
  FacturaListItem,
  mapFactura,
  mapFacturaEstadisticas,
  mapFacturaListItem,
} from '../models/factura.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class FacturaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/factura`;

  list(params: {
    limite: number;
    pagina: number;
    busqueda?: string;
    clienteId?: number | null;
    desde?: string;
    hasta?: string;
  }): Observable<{ items: FacturaListItem[]; total: number }> {
    let httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina))
      .set('busqueda', params.busqueda ?? '');
    if (params.clienteId) httpParams = httpParams.set('cliente_id', String(params.clienteId));
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);

    return this.http
      .get<{ facturas?: ApiFacturaList[]; cantidad?: number }>(this.baseUrl, { params: httpParams })
      .pipe(
        map((res) => ({
          items: (res.facturas ?? []).map(mapFacturaListItem),
          total: Number(res.cantidad ?? 0),
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  estadisticas(): Observable<FacturaEstadisticas> {
    return this.http.get<ApiFacturaEstadisticas>(`${this.baseUrl}/stats/modulo`).pipe(
      map((res) => mapFacturaEstadisticas(res ?? {})),
      catchError(() => of({ diaria: 0, mes: 0 })),
    );
  }

  serieMensual(): Observable<FacturaMesSerie[]> {
    return this.http
      .get<{
        meses?: Array<{
          clave?: string;
          anio?: number | string;
          mes?: number | string;
          valor?: number | string;
          cantidad?: number | string;
        }>;
      }>(`${this.baseUrl}/stats/serie`)
      .pipe(
        map((res) =>
          (res.meses ?? []).map((item) => ({
            clave: String(item.clave ?? ''),
            anio: Number(item.anio ?? 0) || 0,
            mes: Number(item.mes ?? 0) || 0,
            valor: Number(item.valor ?? 0) || 0,
            cantidad: Number(item.cantidad ?? 0) || 0,
          })),
        ),
        catchError(() => of([] as FacturaMesSerie[])),
      );
  }

  downloadExcel(params: {
    busqueda?: string;
    clienteId?: number | null;
    desde?: string;
    hasta?: string;
  }): Observable<Blob> {
    return this.fetchBlob(`${this.baseUrl}/reporte/excel`, this.reportParams(params));
  }

  downloadPdf(params: {
    busqueda?: string;
    clienteId?: number | null;
    desde?: string;
    hasta?: string;
  }): Observable<Blob> {
    return this.fetchBlob(`${this.baseUrl}/reporte/pdf`, this.reportParams(params));
  }

  downloadAnalisis(): Observable<Blob> {
    return this.fetchBlob(`${this.baseUrl}/reporte/analisis`, new HttpParams());
  }

  getById(id: number): Observable<Factura> {
    return this.http.get<{ factura: Record<string, unknown> }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => mapFactura(res.factura ?? {})),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  create(payload: FacturaCreatePayload): Observable<{ mensaje: string; factura: Factura }> {
    return this.guardar(this.http.post<{ mensaje?: string; factura?: Record<string, unknown> }>(this.baseUrl, payload), 'Factura creada correctamente');
  }

  update(id: number, payload: FacturaCreatePayload): Observable<{ mensaje: string; factura: Factura }> {
    return this.guardar(
      this.http.put<{ mensaje?: string; factura?: Record<string, unknown> }>(`${this.baseUrl}/${id}`, payload),
      'Factura actualizada correctamente',
    );
  }

  generar(id: number): Observable<{ mensaje: string; factura: Factura }> {
    return this.http.get<{ mensaje?: string; factura?: Record<string, unknown> }>(`${this.baseUrl}/${id}/generar`).pipe(
      map((res) => ({
        mensaje: res.mensaje || 'Factura generada correctamente.',
        factura: mapFactura(res.factura ?? {}),
      })),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  enviar(id: number): Observable<string> {
    return this.http.get<{ mensaje?: string }>(`${this.baseUrl}/${id}/enviar`).pipe(
      map((res) => res.mensaje || 'Factura enviada correctamente.'),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  anular(id: number): Observable<string> {
    return this.http.delete<{ mensaje?: string }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => res.mensaje || 'Factura anulada correctamente.'),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  registrarRetencion(id: number, numero: string, valor: number, fecha: string): Observable<string> {
    return this.http.post<{ mensaje?: string }>(`${this.baseUrl}/${id}/retencion`, { numero, valor, fecha }).pipe(
      map((res) => res.mensaje || 'Retención registrada correctamente'),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  porSecuencia(numero: string): Observable<Factura> {
    return this.http.get<{ factura: Record<string, unknown> }>(`${this.baseUrl}/${numero}/secuencia`).pipe(
      map((res) => mapFactura(res.factura ?? {})),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  cotizacion(secuencia: string): Observable<Record<string, unknown>> {
    return this.http
      .get<{ cotizacion: Record<string, unknown> }>(`${this.baseUrl}/cotizacion/${encodeURIComponent(secuencia)}`)
      .pipe(
        map((res) => res.cotizacion),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  cotizacionesLote(ids: number[]): Observable<Array<Record<string, unknown>>> {
    return this.http
      .post<{ cotizaciones?: Array<Record<string, unknown>> }>(`${this.baseUrl}/cotizaciones/lote`, { ids })
      .pipe(
        map((res) => res.cotizaciones ?? []),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  guia(secuencia: string): Observable<Record<string, unknown>> {
    return this.http
      .get<{ guia: Record<string, unknown> }>(`${this.baseUrl}/guia/${encodeURIComponent(secuencia)}`)
      .pipe(
        map((res) => res.guia),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  referencia(texto: string): Observable<Array<Record<string, unknown>>> {
    return this.http
      .get<{ guias: Array<Record<string, unknown>> }>(`${this.baseUrl}/referencia/${encodeURIComponent(texto)}`)
      .pipe(
        map((res) => res.guias ?? []),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  private guardar(
    request: Observable<{ mensaje?: string; factura?: Record<string, unknown> }>,
    fallback: string,
  ): Observable<{ mensaje: string; factura: Factura }> {
    return request.pipe(
      map((res) => ({
        mensaje: res.mensaje || fallback,
        factura: mapFactura(res.factura ?? {}),
      })),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  private reportParams(params: {
    busqueda?: string;
    clienteId?: number | null;
    desde?: string;
    hasta?: string;
  }): HttpParams {
    let httpParams = new HttpParams().set('busqueda', params.busqueda ?? '');
    if (params.clienteId) httpParams = httpParams.set('cliente_id', String(params.clienteId));
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);
    return httpParams;
  }

  private fetchBlob(url: string, params: HttpParams): Observable<Blob> {
    return this.http.get(url, { params, responseType: 'blob', observe: 'response' }).pipe(
      map((res) => {
        const blob = res.body;
        if (!blob || blob.size === 0) {
          throw new Error('El archivo está vacío.');
        }
        return blob;
      }),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
          return from(error.error.text()).pipe(
            switchMap((text) => {
              try {
                const body = JSON.parse(text) as { mensaje?: string };
                return throwError(() => new Error(body.mensaje || 'No se pudo descargar el archivo.'));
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
}
