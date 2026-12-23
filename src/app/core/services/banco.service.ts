import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Banco as BancoTransferencia } from '../models/transferencia.model';
import { Banco, BancoFormData, mapBanco } from '../models/banco.model';
import { extractApiError } from '../utils/api.mappers';
import { CachedLoader } from '../utils/cached-load.util';

@Injectable({ providedIn: 'root' })
export class BancoService {
  private readonly http = inject(HttpClient);
  private readonly items = signal<BancoTransferencia[]>([]);
  private readonly loaded = signal(false);
  private readonly loader = new CachedLoader<BancoTransferencia[]>();
  private readonly baseUrl = `${environment.apiUrl}/banco`;

  readonly all = this.items.asReadonly();

  ensureLoaded(): Observable<BancoTransferencia[]> {
    if (this.loaded()) {
      return of(this.items());
    }
    return this.fetchActivos();
  }

  listar(): Observable<Banco[]> {
    return this.http.get<{ bancos?: Array<Parameters<typeof mapBanco>[0]> }>(this.baseUrl).pipe(
      map((res) => (res.bancos ?? []).map((banco) => mapBanco(banco))),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  obtener(id: number): Observable<Banco> {
    return this.http.get<{ banco?: Parameters<typeof mapBanco>[0] | null }>(`${this.baseUrl}/${id}`).pipe(
      map((res) => {
        if (!res.banco) {
          throw new Error('No se encontró información del banco.');
        }
        return mapBanco(res.banco);
      }),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  crear(data: BancoFormData): Observable<string> {
    return this.http
      .post<{ mensaje?: string }>(this.baseUrl, {
        nombre: data.nombre,
        cuenta: data.cuenta,
      })
      .pipe(
        tap(() => this.invalidate()),
        map((res) => res.mensaje || 'Banco agregado correctamente.'),
        catchError((error) => throwError(() => new Error(extractApiError(error)))),
      );
  }

  actualizar(id: number, data: BancoFormData): Observable<string> {
    return this.http
      .put<{ mensaje?: string }>(`${this.baseUrl}/${id}`, {
        nombre: data.nombre,
        cuenta: data.cuenta,
        estado: data.estado,
      })
      .pipe(
        tap(() => this.invalidate()),
        map((res) => res.mensaje || 'Banco actualizado correctamente.'),
        catchError((error) => throwError(() => new Error(extractApiError(error)))),
      );
  }

  desactivar(id: number): Observable<string> {
    return this.http.delete<{ mensaje?: string }>(`${this.baseUrl}/${id}`).pipe(
      tap(() => this.invalidate()),
      map((res) => res.mensaje || 'Banco eliminado correctamente.'),
      catchError((error) => throwError(() => new Error(extractApiError(error)))),
    );
  }

  private fetchActivos(): Observable<BancoTransferencia[]> {
    return this.loader.load(() =>
      this.listar().pipe(
        map((bancos) =>
          bancos
            .filter((banco) => banco.estado)
            .map((banco) => ({
              id: banco.id,
              nombre: banco.nombre,
              cuenta: banco.cuenta,
              estado: banco.estado,
            })),
        ),
        tap((list) => {
          this.items.set(list);
          this.loaded.set(true);
        }),
      ),
    );
  }

  private invalidate(): void {
    this.loader.invalidate();
    this.loaded.set(false);
    this.items.set([]);
  }
}
