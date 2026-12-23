import { CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  CHEQUE_ESTADOS,
  CHEQUE_TIPOS,
  Cheque,
  ChequeAvisos,
  ChequeResumen,
  etiquetaAlertaCheque,
} from '../../../core/models/cheque.model';
import { Cliente } from '../../../core/models/cliente.model';
import { ChequeService } from '../../../core/services/cheque.service';
import { ClienteService } from '../../../core/services/cliente.service';
import { formatFecha as formatearFecha } from '../../../core/utils/fecha.util';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

const PAGE_SIZE = 15;
const FILTERS_KEY = 'inv.ventas.cheques.filters';

@Component({
  selector: 'app-cheques-list',
  imports: [RouterLink, ReactiveFormsModule, PaginationComponent, SearchSelectComponent, CurrencyPipe],
  templateUrl: './cheques-list.component.html',
  styleUrl: './cheques-list.component.scss',
})
export class ChequesListComponent implements OnInit {
  private readonly api = inject(ChequeService);
  private readonly clienteService = inject(ClienteService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly tipos = CHEQUE_TIPOS;
  protected readonly estados = CHEQUE_ESTADOS;
  protected readonly etiquetaAlertaCheque = etiquetaAlertaCheque;
  protected readonly search = signal('');
  protected readonly tipoFilter = signal('');
  protected readonly estadoFilter = signal('');
  protected readonly alertaFilter = signal('');
  protected readonly fechaDesde = signal('');
  protected readonly fechaHasta = signal('');
  protected readonly clienteFilter = signal('');
  protected readonly clienteFilterControl = new FormControl('', { nonNullable: true });
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly items = signal<Cheque[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly resumen = signal<ChequeResumen>({
    cartera: { cantidad: 0, valor: 0 },
    vencidos: { cantidad: 0, valor: 0 },
    hoy: { cantidad: 0, valor: 0 },
    depositados: { cantidad: 0, valor: 0 },
  });
  protected readonly avisos = signal<ChequeAvisos | null>(null);

  protected readonly clienteOptions = computed((): SearchSelectOption[] =>
    this.clientes()
      .slice()
      .sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'))
      .map((cliente) => ({ value: String(cliente.id), label: cliente.nombres })),
  );

  protected readonly hayAvisos = computed(() => {
    const avisos = this.avisos();
    if (!avisos) return false;
    return avisos.vencidos.length + avisos.paraHoy.length + avisos.proximos.length > 0;
  });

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
    this.cargarAvisos();
    this.cargar(saved);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
  }

  protected onTipo(value: string): void {
    this.tipoFilter.set(value);
    this.cargar(1);
  }

  protected onEstado(value: string): void {
    this.estadoFilter.set(value);
    this.alertaFilter.set('');
    this.cargar(1);
  }

  protected onFechaDesde(value: string): void {
    this.fechaDesde.set(value);
  }

  protected onFechaHasta(value: string): void {
    this.fechaHasta.set(value);
  }

  protected filtrarAlerta(alerta: string): void {
    this.alertaFilter.set(this.alertaFilter() === alerta ? '' : alerta);
    this.estadoFilter.set(this.alertaFilter() ? 'cartera' : this.estadoFilter());
    this.cargar(1);
  }

  protected buscar(): void {
    this.cargar(1);
  }

  protected reset(): void {
    this.search.set('');
    this.tipoFilter.set('');
    this.estadoFilter.set('');
    this.alertaFilter.set('');
    this.fechaDesde.set('');
    this.fechaHasta.set('');
    this.clienteFilterControl.setValue('', { emitEvent: false });
    this.clienteFilter.set('');
    this.cargar(1);
  }

  protected onPageChange(page: number): void {
    this.cargar(page);
  }

  protected abrir(item: Cheque): void {
    void this.router.navigate(['/dashboard/ventas/cheques', item.id]);
  }

  protected formatFecha(value: string | null | undefined): string {
    return formatearFecha(value);
  }

  protected badgeClass(item: Cheque): string {
    if (item.estado === 'anulado' || item.estado === 'protestado') return 'badge badge--anulado';
    if (item.estado === 'cobrado') return 'badge badge--facturado';
    if (item.estado === 'depositado' || item.estado === 'endosado') return 'badge badge--proceso';
    if (item.alerta === 'vencido') return 'badge badge--anulado';
    if (item.alerta === 'hoy') return 'badge badge--pendiente';
    return 'badge badge--pendiente';
  }

  protected rowClass(item: Cheque): string {
    if (item.alerta === 'vencido') return 'cheques-list__row cheques-list__row--vencido';
    if (item.alerta === 'hoy') return 'cheques-list__row cheques-list__row--hoy';
    return 'cheques-list__row';
  }

  private cargar(page: number): void {
    this.page.set(page);
    this.loading.set(true);
    this.errorMessage.set(null);
    this.persistFilters();
    this.api
      .list({
        limite: PAGE_SIZE,
        pagina: page,
        tipo: this.tipoFilter(),
        estado: this.estadoFilter(),
        clienteId: this.clienteFilter() ? Number(this.clienteFilter()) : null,
        busqueda: this.search().trim(),
        desde: this.fechaDesde(),
        hasta: this.fechaHasta(),
        alerta: this.alertaFilter(),
      })
      .subscribe({
        next: ({ items, total, resumen }) => {
          this.items.set(items);
          this.total.set(total);
          this.resumen.set(resumen);
          this.loading.set(false);
        },
        error: (err: Error) => {
          this.loading.set(false);
          this.items.set([]);
          this.total.set(0);
          this.errorMessage.set(err.message);
        },
      });
  }

  private cargarAvisos(): void {
    this.api.avisos().subscribe({
      next: (avisos) => this.avisos.set(avisos),
      error: () => this.avisos.set(null),
    });
  }

  private persistFilters(): void {
    sessionStorage.setItem(
      FILTERS_KEY,
      JSON.stringify({
        search: this.search(),
        tipo: this.tipoFilter(),
        estado: this.estadoFilter(),
        alerta: this.alertaFilter(),
        desde: this.fechaDesde(),
        hasta: this.fechaHasta(),
        cliente: this.clienteFilter(),
        page: this.page(),
      }),
    );
  }

  private restoreFilters(): number {
    try {
      const raw = sessionStorage.getItem(FILTERS_KEY);
      if (!raw) return 1;
      const saved = JSON.parse(raw) as {
        search?: string;
        tipo?: string;
        estado?: string;
        alerta?: string;
        desde?: string;
        hasta?: string;
        cliente?: string;
        page?: number;
      };
      this.search.set(saved.search ?? '');
      this.tipoFilter.set(saved.tipo ?? '');
      this.estadoFilter.set(saved.estado ?? '');
      this.alertaFilter.set(saved.alerta ?? '');
      this.fechaDesde.set(saved.desde ?? '');
      this.fechaHasta.set(saved.hasta ?? '');
      this.clienteFilter.set(saved.cliente ?? '');
      this.clienteFilterControl.setValue(saved.cliente ?? '', { emitEvent: false });
      return saved.page && saved.page > 0 ? saved.page : 1;
    } catch {
      return 1;
    }
  }
}
