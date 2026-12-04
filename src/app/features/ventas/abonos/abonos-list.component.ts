import { CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Abono, ABONO_TIPOS, etiquetaTipoAbono } from '../../../core/models/abono.model';
import { Cliente } from '../../../core/models/cliente.model';
import { AbonoService } from '../../../core/services/abono.service';
import { ClienteService } from '../../../core/services/cliente.service';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

const PAGE_SIZE = 15;
const FILTERS_KEY = 'inv.ventas.abonos.filters.v2';

@Component({
  selector: 'app-abonos-list',
  imports: [RouterLink, ReactiveFormsModule, PaginationComponent, SearchSelectComponent, CurrencyPipe],
  templateUrl: './abonos-list.component.html',
  styleUrl: './abonos-list.component.scss',
})
export class AbonosListComponent implements OnInit {
  private readonly api = inject(AbonoService);
  private readonly clienteService = inject(ClienteService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly tipos = ABONO_TIPOS;
  protected readonly etiquetaTipoAbono = etiquetaTipoAbono;
  protected readonly clienteFilter = signal('');
  protected readonly tipoFilter = signal('');
  protected readonly fechaDesde = signal('');
  protected readonly fechaHasta = signal('');
  protected readonly clienteFilterControl = new FormControl('', { nonNullable: true });
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly downloading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly items = signal<Abono[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);

  protected readonly clienteOptions = computed((): SearchSelectOption[] =>
    this.clientes()
      .slice()
      .sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'))
      .map((cliente) => ({ value: String(cliente.id), label: cliente.nombres })),
  );

  ngOnInit(): void {
    const message = (history.state as { successMessage?: string } | null)?.successMessage;
    if (message) {
      this.successMessage.set(message);
      history.replaceState({ ...history.state, successMessage: undefined }, '');
      setTimeout(() => this.successMessage.set(null), 6000);
    }
    const saved = this.restoreFilters();
    this.clienteFilterControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.clienteFilter.set(value);
      this.cargar(1);
    });
    this.clienteService.list().subscribe({
      next: (clientes) => this.clientes.set(clientes),
      error: () => this.clientes.set([]),
    });
    this.cargar(saved);
  }

  protected onTipo(value: string): void {
    this.tipoFilter.set(value);
    this.cargar(1);
  }

  protected onFechaDesde(value: string): void {
    this.fechaDesde.set(value);
  }

  protected onFechaHasta(value: string): void {
    this.fechaHasta.set(value);
  }

  protected buscar(): void {
    this.cargar(1);
  }

  protected reset(): void {
    this.tipoFilter.set('');
    this.fechaDesde.set('');
    this.fechaHasta.set('');
    this.clienteFilterControl.setValue('', { emitEvent: false });
    this.clienteFilter.set('');
    this.cargar(1);
  }

  protected onPageChange(page: number): void {
    this.cargar(page);
  }

  protected abrir(item: Abono): void {
    void this.router.navigate(['/dashboard/ventas/abonos', item.id]);
  }

  protected formatFecha(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value.slice(0, 10);
    return date.toLocaleDateString('es-EC');
  }

  protected badgeClass(tipo: Abono['tipo']): string {
    if (tipo === 'retencion') return 'badge badge--pendiente';
    if (tipo === 'nota_credito') return 'badge badge--proceso';
    return 'badge badge--facturado';
  }

  protected descargarPdf(): void {
    if (this.downloading()) return;
    this.downloading.set(true);
    this.errorMessage.set(null);
    this.api
      .downloadPdf({
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
        tipoId: this.tipoFilter(),
        desde: this.fechaDesde(),
        hasta: this.fechaHasta(),
      })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'Reporte-de-Abonos.pdf';
          a.click();
          URL.revokeObjectURL(url);
          this.downloading.set(false);
        },
        error: (err: Error) => {
          this.downloading.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  private cargar(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.page.set(page);
    this.persistFilters(page);
    this.api
      .list({
        limite: PAGE_SIZE,
        pagina: page,
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
        tipoId: this.tipoFilter(),
        desde: this.fechaDesde(),
        hasta: this.fechaHasta(),
      })
      .subscribe({
        next: ({ items, total }) => {
          this.items.set(items);
          this.total.set(total);
          this.loading.set(false);
        },
        error: (err: Error) => {
          this.loading.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  private persistFilters(page: number): void {
    try {
      localStorage.setItem(
        FILTERS_KEY,
        JSON.stringify({
          clienteId: this.clienteFilter(),
          tipoId: this.tipoFilter(),
          fechaDesde: this.fechaDesde(),
          fechaHasta: this.fechaHasta(),
          page,
        }),
      );
    } catch {
      /* ignore */
    }
  }

  private restoreFilters(): number {
    try {
      const raw = localStorage.getItem(FILTERS_KEY);
      if (!raw) return 1;
      const saved = JSON.parse(raw) as {
        clienteId?: string;
        tipoId?: string;
        fechaDesde?: string;
        fechaHasta?: string;
        page?: number;
      };
      this.tipoFilter.set(saved.tipoId ?? '');
      if (saved.fechaDesde) this.fechaDesde.set(saved.fechaDesde);
      if (saved.fechaHasta) this.fechaHasta.set(saved.fechaHasta);
      this.clienteFilter.set(saved.clienteId ?? '');
      this.clienteFilterControl.setValue(saved.clienteId ?? '', { emitEvent: false });
      return saved.page && saved.page > 0 ? saved.page : 1;
    } catch {
      return 1;
    }
  }

}
