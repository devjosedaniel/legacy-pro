import { CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cliente } from '../../../core/models/cliente.model';
import { Cxc, CXC_ESTADOS_FILTRO, padCxc } from '../../../core/models/cxc.model';
import { ClienteService } from '../../../core/services/cliente.service';
import { CxcService } from '../../../core/services/cxc.service';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';
import { ReporteService } from '../../../core/services/reporte.service';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

const PAGE_SIZE = 15;
const FILTERS_KEY = 'inv.ventas.cxc.filters';

@Component({
  selector: 'app-cxc-list',
  imports: [RouterLink, ReactiveFormsModule, PaginationComponent, SearchSelectComponent, CurrencyPipe],
  templateUrl: './cxc-list.component.html',
  styleUrl: './cxc-list.component.scss',
})
export class CxcListComponent implements OnInit, OnDestroy {
  private readonly api = inject(CxcService);
  private readonly clienteService = inject(ClienteService);
  private readonly reporteService = inject(ReporteService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly padCxc = padCxc;
  protected readonly estados = CXC_ESTADOS_FILTRO;
  protected readonly clienteFilter = signal('');
  protected readonly estadoFilter = signal('1');
  protected readonly fechaCorte = signal('');
  protected readonly clienteFilterControl = new FormControl('', { nonNullable: true });
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly saldos = signal(0);
  protected readonly vencido = signal(0);
  protected readonly loading = signal(false);
  protected readonly downloading = signal<'pdf' | 'excel' | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<Cxc[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);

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
    this.cargar(saved);
  }

  ngOnDestroy(): void {
    this.persistFilters(this.page());
  }

  protected onEstado(value: string): void {
    this.estadoFilter.set(value);
    this.cargar(1);
  }

  protected onFechaCorte(value: string): void {
    this.fechaCorte.set(value);
    this.cargar(1);
  }

  protected buscar(): void {
    this.cargar(1);
  }

  protected reset(): void {
    this.clienteFilterControl.setValue('', { emitEvent: false });
    this.clienteFilter.set('');
    this.estadoFilter.set('1');
    this.fechaCorte.set('');
    this.cargar(1);
  }

  protected onPageChange(page: number): void {
    this.cargar(page);
  }

  protected formatFecha(value: string | null): string {
    return formatearFecha(value);
  }

  protected descargar(kind: 'pdf' | 'excel'): void {
    this.downloading.set(kind);
    this.errorMessage.set(null);
    const filters = {
      clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
      estadoId: this.estadoFilter() || null,
      fechaCorte: this.fechaCorte() || null,
    };
    const req$ = kind === 'pdf' ? this.api.downloadPdf(filters) : this.api.downloadExcel(filters);
    req$.subscribe({
      next: (blob) => {
        this.reporteService.saveBlob(blob, kind === 'pdf' ? 'Reporte CxC.pdf' : 'Reporte CxC.xlsx');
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
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
        estadoId: this.estadoFilter() || null,
        fechaCorte: this.fechaCorte() || null,
      })
      .subscribe({
        next: ({ items, total, saldos, vencido }) => {
          this.items.set(items);
          this.total.set(total);
          this.saldos.set(saldos);
          this.vencido.set(vencido);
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
          estadoId: this.estadoFilter(),
          fechaCorte: this.fechaCorte(),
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
      const saved = JSON.parse(raw) as { clienteId?: string; estadoId?: string; fechaCorte?: string; page?: number };
      this.clienteFilter.set(saved.clienteId ?? '');
      this.clienteFilterControl.setValue(saved.clienteId ?? '', { emitEvent: false });
      this.estadoFilter.set(saved.estadoId || '1');
      this.fechaCorte.set(saved.fechaCorte ?? '');
      return saved.page && saved.page > 0 ? saved.page : 1;
    } catch {
      return 1;
    }
  }
}
