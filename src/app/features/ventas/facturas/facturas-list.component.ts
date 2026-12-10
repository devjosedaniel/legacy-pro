import { CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Cliente } from '../../../core/models/cliente.model';
import {
  FacturaEstadisticas,
  FacturaListItem,
  etiquetaEstadoFactura,
} from '../../../core/models/factura.model';
import { ClienteService } from '../../../core/services/cliente.service';
import { FacturaService } from '../../../core/services/factura.service';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

const PAGE_SIZE = 15;
const FILTERS_KEY = 'inv.ventas.facturas.filters.v1';

@Component({
  selector: 'app-facturas-list',
  imports: [ReactiveFormsModule, RouterLink, PaginationComponent, SearchSelectComponent, CurrencyPipe],
  templateUrl: './facturas-list.component.html',
  styleUrl: './facturas-list.component.scss',
})
export class FacturasListComponent implements OnInit {
  private readonly api = inject(FacturaService);
  private readonly clienteService = inject(ClienteService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly etiquetaEstadoFactura = etiquetaEstadoFactura;
  protected readonly search = signal('');
  protected readonly clienteFilter = signal('');
  protected readonly fechaDesde = signal('');
  protected readonly fechaHasta = signal('');
  protected readonly clienteFilterControl = new FormControl('', { nonNullable: true });
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly downloading = signal<'excel' | 'pdf' | 'analisis' | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<FacturaListItem[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly stats = signal<FacturaEstadisticas>({ diaria: 0, mes: 0 });

  protected readonly clienteOptions = computed((): SearchSelectOption[] =>
    this.clientes()
      .slice()
      .sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'))
      .map((cliente) => ({ value: String(cliente.id), label: cliente.nombres })),
  );

  ngOnInit(): void {
    const saved = this.restoreFilters();
    this.clienteFilterControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.clienteFilter.set(value);
      this.cargar(1);
    });
    this.clienteService.list().subscribe({
      next: (clientes) => this.clientes.set(clientes),
      error: () => this.clientes.set([]),
    });
    this.api.estadisticas().subscribe((stats) => this.stats.set(stats));
    this.cargar(saved);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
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
    this.search.set('');
    this.fechaDesde.set('');
    this.fechaHasta.set('');
    this.clienteFilterControl.setValue('', { emitEvent: false });
    this.clienteFilter.set('');
    this.cargar(1);
  }

  protected onPageChange(page: number): void {
    this.cargar(page);
  }

  protected abrir(item: FacturaListItem): void {
    void this.router.navigate(['/dashboard/ventas/facturas', item.id]);
  }

  protected formatFecha(value: string): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value.slice(0, 10);
    return date.toLocaleDateString('es-EC');
  }

  protected badgeClass(estado: FacturaListItem['estado']): string {
    if (estado === 'anulado') return 'badge badge--anulado';
    if (estado === 'generado') return 'badge badge--facturado';
    return 'badge badge--pendiente';
  }

  protected descargarAnalisis(): void {
    if (this.downloading()) return;
    this.downloading.set('analisis');
    this.errorMessage.set(null);
    this.api.downloadAnalisis().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Analisis Facturas 3 meses cerrados.pdf';
        a.click();
        URL.revokeObjectURL(url);
        this.downloading.set(null);
      },
      error: (err: Error) => {
        this.downloading.set(null);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected descargar(kind: 'excel' | 'pdf'): void {
    if (this.downloading()) return;
    if (!this.fechaDesde() || !this.fechaHasta()) {
      this.errorMessage.set('Indica un rango de fechas para descargar el reporte.');
      return;
    }
    this.downloading.set(kind);
    this.errorMessage.set(null);
    const params = {
      busqueda: this.search().trim(),
      clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
      desde: this.fechaDesde(),
      hasta: this.fechaHasta(),
    };
    const req = kind === 'excel' ? this.api.downloadExcel(params) : this.api.downloadPdf(params);
    req.subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = kind === 'excel' ? 'Reporte Facturas.xlsx' : 'Reporte Facturas.pdf';
        a.click();
        URL.revokeObjectURL(url);
        this.downloading.set(null);
      },
      error: (err: Error) => {
        this.downloading.set(null);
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
        busqueda: this.search().trim(),
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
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
          search: this.search(),
          clienteId: this.clienteFilter(),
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
        search?: string;
        clienteId?: string;
        page?: number;
      };
      this.search.set(saved.search ?? '');
      this.clienteFilter.set(saved.clienteId ?? '');
      this.clienteFilterControl.setValue(saved.clienteId ?? '', { emitEvent: false });
      this.fechaDesde.set('');
      this.fechaHasta.set('');
      return saved.page && saved.page > 0 ? saved.page : 1;
    } catch {
      return 1;
    }
  }
}
