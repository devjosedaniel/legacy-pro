import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiProductoVenta, ProductoVentaItem, mapProductoVenta } from '../models/factura.model';
import { extractApiError } from '../utils/api.mappers';

@Injectable({ providedIn: 'root' })
export class ProductoVentaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/producto-venta`;
  private catalog$?: Observable<ProductoVentaItem[]>;

  list(): Observable<ProductoVentaItem[]> {
    if (!this.catalog$) {
      this.catalog$ = this.http.get<{ productos?: ApiProductoVenta[] }>(this.baseUrl).pipe(
        map((res) => (res.productos ?? []).map(mapProductoVenta)),
        catchError((err) => {
          this.catalog$ = undefined;
          return throwError(() => new Error(extractApiError(err)));
        }),
        shareReplay(1),
      );
    }
    return this.catalog$;
  }

  precios(clienteId: number): Observable<Array<{ id: number; precio: number }>> {
    return this.http
      .get<{ precios?: Array<{ id?: number; precio?: number | string }> }>(
        `${this.baseUrl}/precios/cliente/${clienteId}`,
      )
      .pipe(
        map((res) =>
          (res.precios ?? []).map((p) => ({ id: Number(p.id), precio: Number(p.precio ?? 0) })),
        ),
        catchError((err) => throwError(() => new Error(extractApiError(err)))),
      );
  }
}
