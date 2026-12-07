import { Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Cliente } from '../../../core/models/cliente.model';
import { CIUDADES_POR_PAIS } from '../../../core/models/geo.const';
import { GuiaRemision } from '../../../core/models/guia-remision.model';
import { ClienteService } from '../../../core/services/cliente.service';
import { GuiaRemisionService } from '../../../core/services/guia-remision.service';
import { PermisoService } from '../../../core/services/permiso.service';
import { ReporteService } from '../../../core/services/reporte.service';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

const PAGE_SIZE = 20;
const FILTERS_KEY = 'inv.ventas.guias-pendientes-facturar.filters';

interface SavedFilters {
  search?: string;
  clienteId?: string;
  ciudad?: string;
  page?: number;
}

@Component({
  selector: 'app-guias-pendientes-facturar-list',
  imports: [RouterLink, ReactiveFormsModule, PaginationComponent, SearchSelectComponent],
  templateUrl: './guias-pendientes-facturar-list.component.html',
  styleUrl: './guias-pendientes-facturar-list.component.scss',
})
export class GuiasPendientesFacturarListComponent implements OnInit, OnDestroy {
  private readonly api = inject(GuiaRemisionService);
  private readonly clienteService = inject(ClienteService);
  private readonly reporteService = inject(ReporteService);
  private readonly permisos = inject(PermisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly pageSize = PAGE_SIZE;
  protected puedeVerGuia(): boolean {
    return this.permisos.can('produccion-guias-remision');
  }
  protected readonly search = signal('');
  protected readonly clienteFilter = signal('');
  protected readonly ciudadFilter = signal('');
  protected readonly clienteFilterControl = new FormControl('', { nonNullable: true });
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly downloading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<GuiaRemision[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);

  protected readonly ciudadOptions = Object.values(CIUDADES_POR_PAIS)
    .flat()
    .slice()
    .sort((a, b) => a.localeCompare(b, 'es'));

  protected readonly clienteOptions = computed((): SearchSelectOption[] =>
    this.clientes()
      .slice()
      .sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'))
      .map((cliente) => ({ value: String(cliente.id), label: cliente.nombres })),
  );

  ngOnInit(): void {
    const saved = this.readQuery() ?? this.restoreFilters();
    this.syncQuery(saved);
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

  protected onSearch(value: string): void {
    this.search.set(value);
    this.persistFilters(this.page());
  }

  protected onCiudad(value: string): void {
    this.ciudadFilter.set(value);
    this.cargar(1);
  }

  protected buscar(): void {
    this.cargar(1);
  }

  protected reset(): void {
    this.search.set('');
    this.ciudadFilter.set('');
    this.clienteFilterControl.setValue('', { emitEvent: false });
    this.clienteFilter.set('');
    this.clearPersistedFilters();
    this.cargar(1);
  }

  protected onPageChange(page: number): void {
    this.cargar(page);
  }

  protected formatFecha(value?: string): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('es-EC');
  }

  protected descargarExcel(): void {
    this.downloading.set(true);
    this.errorMessage.set(null);
    this.api
      .downloadPendientesFacturarExcel({
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
        ciudad: this.ciudadFilter() || null,
      })
      .subscribe({
        next: (blob) => {
          this.reporteService.saveBlob(blob, 'guias-pendientes-por-facturar.xlsx');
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
    this.syncQuery(page);
    this.api
      .fetchPendientesFacturar({
        page,
        pageSize: PAGE_SIZE,
        busqueda: this.search().trim(),
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
        ciudad: this.ciudadFilter() || null,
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

  private currentFilters(page: number): SavedFilters {
    return {
      search: this.search(),
      clienteId: this.clienteFilter(),
      ciudad: this.ciudadFilter(),
      page,
    };
  }

  private persistFilters(page: number): void {
    const payload = this.currentFilters(page);
    const hasSomething =
      !!payload.search?.trim() || !!payload.clienteId || !!payload.ciudad || (payload.page ?? 1) > 1;
    try {
      if (!hasSomething) {
        localStorage.removeItem(FILTERS_KEY);
        return;
      }
      localStorage.setItem(FILTERS_KEY, JSON.stringify(payload));
    } catch {
      /* ignore */
    }
  }

  private restoreFilters(): number {
    try {
      const raw = localStorage.getItem(FILTERS_KEY);
      if (!raw) return 1;
      return this.applySaved(JSON.parse(raw) as SavedFilters);
    } catch {
      return 1;
    }
  }

  private readQuery(): number | null {
    const params = this.route.snapshot.queryParamMap;
    if (!params.keys.length) return null;
    return this.applySaved({
      search: params.get('q') ?? '',
      clienteId: params.get('cliente') ?? '',
      ciudad: params.get('ciudad') ?? '',
      page: Number(params.get('pagina') || 1),
    });
  }

  private applySaved(saved: SavedFilters): number {
    this.search.set(saved.search ?? '');
    const clienteId = saved.clienteId ?? '';
    this.clienteFilter.set(clienteId);
    this.clienteFilterControl.setValue(clienteId, { emitEvent: false });
    this.ciudadFilter.set(saved.ciudad ?? '');
    const page = Number(saved.page);
    return Number.isFinite(page) && page > 0 ? page : 1;
  }

  private syncQuery(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        q: this.search().trim() || null,
        cliente: this.clienteFilter() || null,
        ciudad: this.ciudadFilter() || null,
        pagina: page > 1 ? page : null,
      },
    });
  }

  private clearPersistedFilters(): void {
    try {
      localStorage.removeItem(FILTERS_KEY);
    } catch {
      /* ignore */
    }
  }
}
