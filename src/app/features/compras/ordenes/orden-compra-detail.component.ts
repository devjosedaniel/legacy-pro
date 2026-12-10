import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  OrdenCompra,
  ordenFlujo,
  ordenFlujoNombre,
  padOrdenSecuencia,
  parseProveedorEmails,
  puedeEditarOrden,
  urgenciaNombre,
} from '../../../core/models/orden-compra.model';
import { OrdenCompraService } from '../../../core/services/orden-compra.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';

@Component({
  selector: 'app-orden-compra-detail',
  imports: [RouterLink, CurrencyPipe, FormsModule, ConfirmDialogComponent],
  templateUrl: './orden-compra-detail.component.html',
  styleUrl: './orden-compra-detail.component.scss',
})
export class OrdenCompraDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly ordenService = inject(OrdenCompraService);

  protected readonly padOrdenSecuencia = padOrdenSecuencia;
  protected readonly urgenciaNombre = urgenciaNombre;
  protected readonly ordenFlujo = ordenFlujo;
  protected readonly ordenFlujoNombre = ordenFlujoNombre;
  protected readonly puedeEditarOrden = puedeEditarOrden;
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly item = signal<OrdenCompra | null>(null);
  protected readonly downloading = signal(false);
  protected readonly sending = signal(false);
  protected readonly savingDespacho = signal(false);
  protected readonly marking = signal(false);
  protected readonly anulating = signal(false);
  protected readonly showAnular = signal(false);
  protected motivoAnula = '';
  protected readonly showEmail = signal(false);
  protected readonly showMarcar = signal(false);
  protected readonly extraEmail = signal('');
  protected readonly despachos = signal<Record<number, number>>({});

  protected readonly destinatarios = computed(() => {
    const item = this.item();
    const extras = parseProveedorEmails(this.extraEmail());
    const base = parseProveedorEmails(item?.proveedorEmail);
    return Array.from(new Set([...base, ...extras]));
  });

  ngOnInit(): void {
    const message = (history.state as { successMessage?: string } | null)?.successMessage;
    if (message) {
      this.successMessage.set(message);
      history.replaceState({ ...history.state, successMessage: undefined }, '');
    }

    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.loading.set(false);
      this.errorMessage.set('Orden de compra no válida.');
      return;
    }
    this.cargar(id);
  }

  protected formatFecha(value: string): string {
    if (!value) return '—';
    const date = new Date(value + (value.length <= 10 ? 'T00:00:00' : ''));
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  protected subtotal(cantidad: number, precio: number): number {
    return Number(cantidad || 0) * Number(precio || 0);
  }

  protected total(item: OrdenCompra): number {
    return item.detalles.reduce((sum, linea) => sum + this.subtotal(linea.cantidad, linea.precio), 0);
  }

  protected setDespacho(id: number, value: number | string): void {
    this.despachos.update((current) => ({ ...current, [id]: Number(value) }));
  }

  protected downloadPdf(): void {
    const item = this.item();
    if (!item) return;
    this.downloading.set(true);
    this.errorMessage.set(null);
    this.ordenService.downloadPdf(item.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `OC-${padOrdenSecuencia(item.secuencia)}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        this.downloading.set(false);
      },
      error: (err: Error) => {
        this.downloading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected confirmarEmail(): void {
    const item = this.item();
    if (!item) return;
    if (this.destinatarios().length === 0) {
      this.errorMessage.set('Indica al menos un correo válido.');
      return;
    }
    this.sending.set(true);
    this.errorMessage.set(null);
    this.ordenService.enviarEmail(item.id, this.extraEmail()).subscribe({
      next: (mensaje) => {
        this.sending.set(false);
        this.showEmail.set(false);
        this.successMessage.set(mensaje);
        this.item.update((current) => (current ? { ...current, enviado: true } : current));
      },
      error: (err: Error) => {
        this.sending.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected guardarDespacho(): void {
    const item = this.item();
    if (!item) return;
    const payload = item.detalles.map((linea) => ({
      id: linea.id,
      cantidad: Number(this.despachos()[linea.id] ?? linea.despachado ?? 0),
    }));
    const invalida = item.detalles.find((linea, index) => payload[index].cantidad > linea.cantidad);
    if (invalida) {
      this.errorMessage.set(`"${invalida.descripcion}" no puede superar lo pedido (${invalida.cantidad}).`);
      return;
    }
    this.savingDespacho.set(true);
    this.errorMessage.set(null);
    this.ordenService.updateDespacho(item.id, payload).subscribe({
      next: (mensaje) => {
        this.savingDespacho.set(false);
        this.successMessage.set(mensaje);
        this.cargar(item.id);
      },
      error: (err: Error) => {
        this.savingDespacho.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected confirmarMarcar(): void {
    const item = this.item();
    if (!item) return;
    this.marking.set(true);
    this.errorMessage.set(null);
    this.ordenService.marcarDespachada(item.id).subscribe({
      next: (mensaje) => {
        this.marking.set(false);
        this.showMarcar.set(false);
        this.successMessage.set(mensaje);
        this.cargar(item.id);
      },
      error: (err: Error) => {
        this.marking.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected confirmarAnular(): void {
    const item = this.item();
    const motivo = this.motivoAnula.trim();
    if (!item) return;
    if (motivo.length < 5) {
      this.errorMessage.set('El motivo debe ser descriptivo (mínimo 5 caracteres).');
      return;
    }
    this.anulating.set(true);
    this.errorMessage.set(null);
    this.ordenService.anular(item.id, motivo).subscribe({
      next: (mensaje) => {
        this.anulating.set(false);
        this.showAnular.set(false);
        this.successMessage.set(mensaje);
        this.cargar(item.id);
      },
      error: (err: Error) => {
        this.anulating.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private cargar(id: number): void {
    this.loading.set(true);
    this.ordenService.getById(id).subscribe({
      next: (orden) => {
        this.item.set(orden);
        const mapa: Record<number, number> = {};
        orden.detalles.forEach((linea) => {
          mapa[linea.id] = Number(linea.despachado || 0);
        });
        this.despachos.set(mapa);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
