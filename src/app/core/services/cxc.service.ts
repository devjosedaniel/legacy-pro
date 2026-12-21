import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Cxc, mapCxc } from '../models/cxc.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class CxcService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/cxc`;

  list(params: {
    limite: number;
    pagina: number;
    clienteId?: number | null;
    estadoId?: string | number | null;
    fechaCorte?: string | null;
  }): Observable<{ items: Cxc[]; total: number; saldos: number; vencido: number }> {
    let httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina));
    if (params.clienteId) {
      httpParams = httpParams.set('cliente_id', String(params.clienteId));
    }
    if (params.estadoId != null && params.estadoId !== '') {
      httpParams = httpParams.set('estado_id', String(params.estadoId));
    }
    if (params.fechaCorte) {
      httpParams = httpParams.set('fecha_corte', params.fechaCorte);
    }
    return this.http
      .get<{
        cxc?: Record<string, unknown>[];
        cantidad?: number;
        saldos?: number;
        vencido?: number;
      }>(this.baseUrl, { params: httpParams })
      .pipe(
        map((res) => ({
          items: (res.cxc ?? []).map(mapCxc),
          total: Number(res.cantidad ?? 0),
          saldos: Number(res.saldos ?? 0),
          vencido: Number(res.vencido ?? 0),
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  getById(id: number): Observable<Cxc> {
    return this.http.get<{ cxc?: Record<string, unknown> }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => {
        if (!res.cxc) {
          throw new Error('Cuenta por cobrar no encontrada.');
        }
        return mapCxc(res.cxc);
      }),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  downloadPdf(params: { clienteId?: number | null; estadoId?: string | number | null; fechaCorte?: string | null }): Observable<Blob> {
    return this.fetchBlob(`${this.baseUrl}/reporte/pdf`, this.reportParams(params));
  }

  downloadExcel(params: { clienteId?: number | null; estadoId?: string | number | null; fechaCorte?: string | null }): Observable<Blob> {
    return this.fetchBlob(`${this.baseUrl}/reporte/excel`, this.reportParams(params));
  }

  private reportParams(params: { clienteId?: number | null; estadoId?: string | number | null; fechaCorte?: string | null }): HttpParams {
    let httpParams = new HttpParams();
    if (params.clienteId) {
      httpParams = httpParams.set('cliente_id', String(params.clienteId));
    }
    if (params.estadoId != null && params.estadoId !== '') {
      httpParams = httpParams.set('estado_id', String(params.estadoId));
    }
    if (params.fechaCorte) {
      httpParams = httpParams.set('fecha_corte', params.fechaCorte);
    }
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
