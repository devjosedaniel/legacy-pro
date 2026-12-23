import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Cheque,
  ChequeAvisos,
  ChequeFormPayload,
  ChequeResumen,
  mapCheque,
  mapResumen,
  mapTotales,
} from '../models/cheque.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class ChequeService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/cheque`;

  list(params: {
    limite: number;
    pagina: number;
    tipo?: string;
    estado?: string;
    clienteId?: number | null;
    busqueda?: string;
    desde?: string;
    hasta?: string;
    alerta?: string;
  }): Observable<{ items: Cheque[]; total: number; resumen: ChequeResumen }> {
    let httpParams = new HttpParams()
      .set('limite', String(params.limite))
      .set('pagina', String(params.pagina));
    if (params.tipo) httpParams = httpParams.set('tipo', params.tipo);
    if (params.estado) httpParams = httpParams.set('estado', params.estado);
    if (params.clienteId) httpParams = httpParams.set('cliente_id', String(params.clienteId));
    if (params.busqueda) httpParams = httpParams.set('busqueda', params.busqueda);
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);
    if (params.alerta) httpParams = httpParams.set('alerta', params.alerta);

    return this.http
      .get<{
        cheques?: Parameters<typeof mapCheque>[0][];
        cantidad?: number;
        resumen?: Parameters<typeof mapResumen>[0];
      }>(this.baseUrl, { params: httpParams })
      .pipe(
        map((res) => ({
          items: (res.cheques ?? []).map(mapCheque),
          total: Number(res.cantidad ?? 0),
          resumen: mapResumen(res.resumen),
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  avisos(): Observable<ChequeAvisos> {
    return this.http
      .get<{
        hoy?: string;
        resumen?: {
          vencidos?: { cantidad?: number; valor?: number };
          hoy?: { cantidad?: number; valor?: number };
          proximos_3?: { cantidad?: number; valor?: number };
          proximos_7?: { cantidad?: number; valor?: number };
          cartera?: { cantidad?: number; valor?: number };
          depositados?: { cantidad?: number; valor?: number };
        };
        vencidos?: Parameters<typeof mapCheque>[0][];
        para_hoy?: Parameters<typeof mapCheque>[0][];
        proximos?: Parameters<typeof mapCheque>[0][];
      }>(`${this.baseUrl}/avisos`)
      .pipe(
        map((res) => ({
          hoy: res.hoy ?? '',
          resumen: {
            ...mapResumen(res.resumen),
            proximos3: mapTotales(res.resumen?.proximos_3),
            proximos7: mapTotales(res.resumen?.proximos_7),
          },
          vencidos: (res.vencidos ?? []).map(mapCheque),
          paraHoy: (res.para_hoy ?? []).map(mapCheque),
          proximos: (res.proximos ?? []).map(mapCheque),
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  getById(id: number): Observable<Cheque> {
    return this.http.get<{ cheque: Parameters<typeof mapCheque>[0] | null }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => {
        if (!res.cheque) throw new Error('No se encontró el cheque.');
        return mapCheque(res.cheque);
      }),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }

  create(payload: ChequeFormPayload): Observable<{ cheque: Cheque; mensaje: string }> {
    return this.http
      .post<{ cheque?: Parameters<typeof mapCheque>[0]; mensaje?: string }>(this.baseUrl, payload)
      .pipe(
        map((res) => ({
          cheque: res.cheque ? mapCheque(res.cheque) : ({ id: 0 } as Cheque),
          mensaje: res.mensaje || 'Cheque registrado.',
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  update(id: number, payload: ChequeFormPayload): Observable<{ cheque: Cheque; mensaje: string }> {
    return this.http
      .put<{ cheque?: Parameters<typeof mapCheque>[0]; mensaje?: string }>(`${this.baseUrl}/${id}`, payload)
      .pipe(
        map((res) => ({
          cheque: res.cheque ? mapCheque(res.cheque) : ({ id } as Cheque),
          mensaje: res.mensaje || 'Cheque actualizado.',
        })),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }

  depositar(id: number, payload: { fecha?: string; banco_id?: number | null }): Observable<string> {
    return this.accion(id, 'depositar', payload);
  }

  cobrar(id: number, fecha?: string): Observable<string> {
    return this.accion(id, 'cobrar', fecha ? { fecha } : {});
  }

  protestar(id: number, motivo: string): Observable<string> {
    return this.accion(id, 'protestar', { motivo });
  }

  endosar(id: number, beneficiario: string, motivo?: string): Observable<string> {
    return this.accion(id, 'endosar', { beneficiario, motivo: motivo || '' });
  }

  anular(id: number, motivo: string): Observable<string> {
    return this.accion(id, 'anular', { motivo });
  }

  revertir(id: number): Observable<string> {
    return this.accion(id, 'revertir', {});
  }

  private accion(id: number, accion: string, body: Record<string, unknown>): Observable<string> {
    return this.http.post<{ mensaje?: string }>(`${this.baseUrl}/${id}/${accion}`, body).pipe(
      map((res) => res.mensaje || 'Cheque actualizado.'),
      catchError((err) => throwError(() => new Error(extractApiError(err)))),
    );
  }
}
