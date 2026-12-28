import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Cxp } from '../../../core/models/factura-compra.model';
import { FacturaCompraService } from '../../../core/services/factura-compra.service';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-cxp-list',
  imports: [RouterLink, CurrencyPipe, PaginationComponent],
  templateUrl: './cxp-list.component.html',
  styleUrl: './cxp-list.component.scss',
})
export class CxpListComponent implements OnInit {
  protected readonly formatFecha = formatearFecha;
  private readonly api = inject(FacturaCompraService);

  protected readonly estado = signal('1');
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly saldos = signal(0);
  protected readonly vencido = signal(0);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<Cxp[]>([]);
  protected readonly pageSize = 15;

  ngOnInit(): void {
    this.cargar(1);
  }

  protected onEstado(value: string): void {
    this.estado.set(value);
    this.cargar(1);
  }

  protected cargar(page: number): void {
    this.page.set(page);
    this.loading.set(true);
    this.errorMessage.set(null);
    this.api.listCxp({ limite: this.pageSize, pagina: page, estadoId: this.estado() }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.saldos.set(res.saldos);
        this.vencido.set(res.vencido);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
