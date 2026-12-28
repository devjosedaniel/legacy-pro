import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FacturaCompra } from '../../../core/models/factura-compra.model';
import { FacturaCompraService } from '../../../core/services/factura-compra.service';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-facturas-compra-list',
  imports: [RouterLink, CurrencyPipe, PaginationComponent],
  templateUrl: './facturas-compra-list.component.html',
  styleUrl: './facturas-compra-list.component.scss',
})
export class FacturasCompraListComponent implements OnInit {
  protected readonly formatFecha = formatearFecha;
  private readonly api = inject(FacturaCompraService);

  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<FacturaCompra[]>([]);
  protected readonly pageSize = 15;

  ngOnInit(): void {
    this.cargar(1);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.cargar(1);
  }

  protected cargar(page: number): void {
    this.page.set(page);
    this.loading.set(true);
    this.errorMessage.set(null);
    this.api.list({ limite: this.pageSize, pagina: page, busqueda: this.search() }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
