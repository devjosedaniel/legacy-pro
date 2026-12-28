import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Cxp, CxpAplicacion, CxpTransferenciaDisponible } from '../../../core/models/factura-compra.model';
import { FacturaCompraService } from '../../../core/services/factura-compra.service';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';

@Component({
  selector: 'app-cxp-detail',
  imports: [RouterLink, CurrencyPipe, FormsModule],
  templateUrl: './cxp-detail.component.html',
  styleUrl: './cxp-detail.component.scss',
})
export class CxpDetailComponent implements OnInit {
  protected readonly formatFecha = formatearFecha;
  private readonly api = inject(FacturaCompraService);
  private readonly route = inject(ActivatedRoute);

  protected readonly cuenta = signal<Cxp | null>(null);
  protected readonly aplicaciones = signal<CxpAplicacion[]>([]);
  protected readonly transferencias = signal<CxpTransferenciaDisponible[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected transferenciaId = '';
  protected valor = 0;

  ngOnInit(): void {
    this.cargar();
  }

  protected aplicar(): void {
    const cuenta = this.cuenta();
    const transferenciaId = Number(this.transferenciaId);
    if (!cuenta || !transferenciaId || this.valor <= 0) {
      this.errorMessage.set('Elige la transferencia y el valor a aplicar.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    this.api.aplicar(cuenta.id, transferenciaId, this.valor).subscribe({
      next: (mensaje) => {
        this.saving.set(false);
        this.successMessage.set(mensaje);
        this.cargar();
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected revertir(aplicacion: CxpAplicacion): void {
    this.api.revertir(aplicacion.id).subscribe({
      next: (mensaje) => {
        this.successMessage.set(mensaje);
        this.cargar();
      },
      error: (err: Error) => this.errorMessage.set(err.message),
    });
  }

  protected onTransferencia(id: string): void {
    this.transferenciaId = id;
    const cuenta = this.cuenta();
    const transferencia = this.transferencias().find((item) => String(item.id) === id);
    if (!cuenta || !transferencia) return;
    this.valor = Math.min(cuenta.saldo, transferencia.saldo);
  }

  private cargar(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.loading.set(true);
    this.api.getCxp(id).subscribe({
      next: (res) => {
        this.cuenta.set(res.cuenta);
        this.aplicaciones.set(res.aplicaciones.filter((item) => item.activa));
        this.transferencias.set(res.transferencias);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
