import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Abono,
  AbonoCreatePayload,
  BancoOpcion,
  CxcPendiente,
  mapAbono,
  mapBanco,
  mapCxcAbono,
} from '../models/abono.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class AbonoService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/abono`;

  list(params: {
    limite: number;
    pagina: number;
    clienteId?: number | null;
    tipoId?: string;
    desde?: string;
    hasta?: string;
  }): Observable<{ items: Abono[]; total: number }> {
    let httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina));
    if (params.clienteId) httpParams = httpParams.set('cliente_id', String(params.clienteId));
    if (params.tipoId) httpParams = httpParams.set('tipo_id', params.tipoId);
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);

    return this.http.get<{ abonos?: Parameters<typeof mapAbono>[0][]; cantidad?: number }>(this.baseUrl, { params: httpParams }).pipe(
      map((res) => ({
        items: (res.abonos ?? []).map(mapAbono),
        total: Number(res.cantidad ?? 0),
      })),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  getById(id: number): Observable<Abono> {
    return this.http.get<{ abono: Parameters<typeof mapAbono>[0] | null }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => {
        if (!res.abono) throw new Error('No se encontró el abono.');
        return mapAbono(res.abono);
      }),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  create(payload: AbonoCreatePayload): Observable<{ abono: Abono; mensaje: string }> {
    return this.http
      .post<{ abono?: Parameters<typeof mapAbono>[0]; mensaje?: string }>(this.baseUrl, payload)
      .pipe(
        map((res) => ({
          abono: res.abono ? mapAbono(res.abono) : ({ id: 0 } as Abono),
          mensaje: res.mensaje || 'Abono registrado correctamente.',
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  anular(id: number): Observable<string> {
    return this.http.delete<{ mensaje?: string }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => res.mensaje || 'Abono anulado correctamente.'),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  downloadPdf(params: {
    clienteId?: number | null;
    tipoId?: string;
    desde?: string;
    hasta?: string;
  }): Observable<Blob> {
    let httpParams = new HttpParams();
    if (params.clienteId) httpParams = httpParams.set('cliente_id', String(params.clienteId));
    if (params.tipoId) httpParams = httpParams.set('tipo_id', params.tipoId);
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);
    return this.fetchBlob(`${this.baseUrl}/reporte/pdf`, httpParams);
  }

  bancos(): Observable<BancoOpcion[]> {
    return this.http.get<{ bancos?: Array<{ id: number; nombre?: string; cuenta?: string; estado?: boolean | number }> }>(`${environment.apiUrl}/banco`).pipe(
      map((res) =>
        (res.bancos ?? [])
          .filter((b) => b.estado !== false && b.estado !== 0)
          .map(mapBanco)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      ),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  cuentasCliente(clienteId: number): Observable<{ cuentas: CxcPendiente[]; deuda: number }> {
    const params = new HttpParams()
      .set('cliente_id', String(clienteId))
      .set('estado_id', '1')
      .set('limite', '200')
      .set('pagina', '1');
    return this.http.get<{ cxc?: Record<string, unknown>[]; saldos?: number }>(`${environment.apiUrl}/cxc`, { params }).pipe(
      map((res) => {
        const rows = (res.cxc ?? []).map(mapCxcAbono).filter((cuenta) => cuenta.saldo > 0);
        const deuda = rows.reduce((sum, row) => sum + row.saldo, 0);
        return { cuentas: rows, deuda };
      }),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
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
