import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Abono, etiquetaTipoAbono, padCxc } from '../../../core/models/abono.model';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';
import { AbonoService } from '../../../core/services/abono.service';

@Component({
  selector: 'app-abono-detail',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './abono-detail.component.html',
  styleUrl: './abono-detail.component.scss',
})
export class AbonoDetailComponent implements OnInit {
  protected readonly formatFecha = formatearFecha;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(AbonoService);

  protected readonly padCxc = padCxc;
  protected readonly etiquetaTipoAbono = etiquetaTipoAbono;
  protected readonly loading = signal(true);
  protected readonly confirmOpen = signal(false);
  protected readonly confirmLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly item = signal<Abono | null>(null);

  ngOnInit(): void {
    const message = (history.state as { successMessage?: string } | null)?.successMessage;
    if (message) this.successMessage.set(message);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.loading.set(false);
      this.errorMessage.set('Abono no válido.');
      return;
    }
    this.cargar(id);
  }

  protected badgeClass(tipo: Abono['tipo']): string {
    if (tipo === 'retencion') return 'badge badge--pendiente';
    if (tipo === 'nota_credito') return 'badge badge--proceso';
    return 'badge badge--ok';
  }

  protected askAnular(): void {
    this.confirmOpen.set(true);
  }

  protected onCancelAnular(): void {
    this.confirmOpen.set(false);
  }

  protected onConfirmAnular(): void {
    const abono = this.item();
    if (!abono) return;
    this.confirmLoading.set(true);
    this.errorMessage.set(null);
    this.api.anular(abono.id).subscribe({
      next: (mensaje) => {
        this.confirmLoading.set(false);
        void this.router.navigate(['/dashboard/ventas/abonos'], { state: { successMessage: mensaje } });
      },
      error: (err: Error) => {
        this.confirmLoading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private cargar(id: number): void {
    this.loading.set(true);
    this.api.getById(id).subscribe({
      next: (abono) => {
        this.item.set(abono);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
