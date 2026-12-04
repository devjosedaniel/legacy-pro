import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiFacturaEstadisticas,
  ApiFacturaList,
  FacturaEstadisticas,
  FacturaListItem,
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
