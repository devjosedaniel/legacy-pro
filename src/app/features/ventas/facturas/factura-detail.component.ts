import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Factura, etiquetaEstadoFactura } from '../../../core/models/factura.model';
import { formatFecha as formatearFecha, hoyLocal } from '../../../core/utils/fecha.util';
import { FacturaService } from '../../../core/services/factura.service';

@Component({
  selector: 'app-factura-detail',
  imports: [RouterLink, CurrencyPipe, FormsModule],
  templateUrl: './factura-detail.component.html',
  styleUrl: './factura-detail.component.scss',
})
export class FacturaDetailComponent implements OnInit {
  private readonly api = inject(FacturaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly etiquetaEstadoFactura = etiquetaEstadoFactura;
  protected readonly formatFecha = formatearFecha;
  protected readonly loading = signal(true);
  protected readonly generating = signal(false);
  protected readonly sending = signal(false);
  protected readonly savingRet = signal(false);
  protected readonly confirmingAnula = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly factura = signal<Factura | null>(null);
  protected retNumero = '';
  protected retValor: number | null = null;
  protected retFecha = hoyLocal();

  protected correos(email: string | null | undefined): string[] {
    return (email || '')
      .split(/[,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      void this.router.navigate(['/dashboard/ventas/facturas']);
      return;
    }
    this.cargar(id);
  }

  protected badgeClass(estado: Factura['estado']): string {
    if (estado === 'anulado') return 'badge badge--anulado';
    if (estado === 'generado') return 'badge badge--facturado';
    return 'badge badge--pendiente';
  }

  protected generar(): void {
    const f = this.factura();
    if (!f || this.generating()) return;
    this.generating.set(true);
    this.errorMessage.set(null);
    this.api.generar(f.id).subscribe({
      next: (res) => {
        this.generating.set(false);
        this.successMessage.set(res.mensaje);
        this.factura.set(res.factura);
      },
      error: (err: Error) => {
        this.generating.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected enviar(): void {
    const f = this.factura();
    if (!f || this.sending()) return;
    this.sending.set(true);
    this.errorMessage.set(null);
    this.api.enviar(f.id).subscribe({
      next: (mensaje) => {
        this.sending.set(false);
        this.successMessage.set(mensaje);
      },
      error: (err: Error) => {
        this.sending.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected abrirRide(): void {
    const url = this.factura()?.urlRide;
    if (url) window.open(url, '_blank', 'noopener');
  }

  protected anular(): void {
    const f = this.factura();
    if (!f) return;
    this.confirmingAnula.set(false);
    this.api.anular(f.id).subscribe({
      next: (mensaje) => {
        this.successMessage.set(mensaje);
        this.cargar(f.id);
      },
      error: (err: Error) => this.errorMessage.set(err.message),
    });
  }

  protected registrarRetencion(): void {
    const f = this.factura();
    if (!f || !this.retNumero || this.retValor == null || !this.retFecha) return;
    this.savingRet.set(true);
    this.errorMessage.set(null);
    this.api.registrarRetencion(f.id, this.retNumero, this.retValor, this.retFecha).subscribe({
      next: (mensaje) => {
        this.savingRet.set(false);
        this.successMessage.set(mensaje);
        this.retNumero = '';
        this.retValor = null;
        this.cargar(f.id);
      },
      error: (err: Error) => {
        this.savingRet.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private cargar(id: number): void {
    this.loading.set(true);
    this.api.getById(id).subscribe({
      next: (factura) => {
        this.factura.set(factura);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
