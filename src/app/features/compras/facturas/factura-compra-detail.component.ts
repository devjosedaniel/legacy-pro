import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FacturaCompra } from '../../../core/models/factura-compra.model';
import { FacturaCompraService } from '../../../core/services/factura-compra.service';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';

@Component({
  selector: 'app-factura-compra-detail',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './factura-compra-detail.component.html',
  styleUrl: './factura-compra-detail.component.scss',
})
export class FacturaCompraDetailComponent implements OnInit {
  protected readonly formatFecha = formatearFecha;
  private readonly api = inject(FacturaCompraService);
  private readonly route = inject(ActivatedRoute);

  protected readonly item = signal<FacturaCompra | null>(null);
  protected readonly loading = signal(true);
  protected readonly anulando = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  ngOnInit(): void {
    const message = (history.state as { successMessage?: string } | null)?.successMessage;
    if (message) this.successMessage.set(message);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.get(id).subscribe({
      next: (factura) => {
        this.item.set(factura);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected anular(): void {
    const item = this.item();
    if (!item || this.anulando()) return;
    this.anulando.set(true);
    this.api.anular(item.id).subscribe({
      next: (mensaje) => {
        this.anulando.set(false);
        this.successMessage.set(mensaje);
        this.item.set({ ...item, activa: false, saldo: 0, estadoCuenta: 'Anulado' });
      },
      error: (err: Error) => {
        this.anulando.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
