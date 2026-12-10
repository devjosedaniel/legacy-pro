import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cliente } from '../../../core/models/cliente.model';
import { CIUDADES_POR_PAIS } from '../../../core/models/geo.const';
import { GuiaCotizacionRef, GuiaRemision } from '../../../core/models/guia-remision.model';
import { ClienteService } from '../../../core/services/cliente.service';
import { GuiaRemisionService } from '../../../core/services/guia-remision.service';
import { PermisoService } from '../../../core/services/permiso.service';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

const FILTERS_KEY = 'inv.ventas.control-facturas.filters';

@Component({
  selector: 'app-control-facturas',
  imports: [RouterLink, ReactiveFormsModule, SearchSelectComponent],
  templateUrl: './control-facturas.component.html',
  styleUrl: './control-facturas.component.scss',
})
export class ControlFacturasComponent implements OnInit {
  private readonly api = inject(GuiaRemisionService);
  private readonly clienteService = inject(ClienteService);
  private readonly permisos = inject(PermisoService);

  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly items = signal<GuiaRemision[]>([]);
  protected readonly searched = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly confirmOpen = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly clienteControl = new FormControl('', { nonNullable: true });
  protected readonly busqueda = signal('');
  protected readonly ciudad = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');

  protected readonly selectedGuiaIds = signal<Set<number>>(new Set());
  protected readonly selectedCotizIds = signal<Set<number>>(new Set());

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

  protected readonly pendientes = computed(() => this.items().filter((item) => !item.facturado));

  protected readonly seleccionadas = computed(() => {
    const guiaIds = this.selectedGuiaIds();
    const cotizIds = this.selectedCotizIds();
    const guias = this.items().filter((item) => guiaIds.has(item.id));
    const cotizaciones: Array<GuiaCotizacionRef & { guiaId: number }> = [];
    for (const item of this.items()) {
      if (guiaIds.has(item.id)) continue;
      for (const cotiz of item.cotizaciones) {
        if (cotiz.id && cotizIds.has(cotiz.id)) {
          cotizaciones.push({ ...cotiz, guiaId: item.id });
        }
      }
    }
    return { guias, cotizaciones };
  });

  protected readonly totalSeleccion = computed(
    () => this.seleccionadas().guias.length + this.seleccionadas().cotizaciones.length,
  );

  protected readonly todosMarcados = computed(() => {
    const pendientes = this.pendientes();
    if (pendientes.length === 0) return false;
    const ids = this.selectedGuiaIds();
    return pendientes.every((item) => ids.has(item.id));
  });

  ngOnInit(): void {
    this.restoreFilters();
    this.clienteControl.valueChanges.subscribe(() => this.persistFilters());
    this.clienteService.list().subscribe({
      next: (clientes) => this.clientes.set(clientes),
      error: () => this.clientes.set([]),
    });
    if (this.clienteControl.value) {
      this.buscar();
    }
  }

  protected puedeVerGuia(): boolean {
    return this.permisos.can('produccion-guias-remision');
  }

  protected onBusqueda(value: string): void {
    this.busqueda.set(value);
    this.persistFilters();
  }

  protected onCiudad(value: string): void {
    this.ciudad.set(value);
    this.persistFilters();
  }

  protected onDesde(value: string): void {
    this.desde.set(value);
    this.persistFilters();
  }

  protected onHasta(value: string): void {
    this.hasta.set(value);
    this.persistFilters();
  }

  protected buscar(): void {
    const clienteId = Number(this.clienteControl.value);
    if (!clienteId) {
      this.errorMessage.set('Seleccione un cliente para buscar.');
      return;
    }
    if ((this.desde() && !this.hasta()) || (!this.desde() && this.hasta())) {
      this.errorMessage.set('Indique fecha desde y hasta, o deje ambas vacías.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.confirmOpen.set(false);
    this.clearSelection();
    this.persistFilters();
    this.api
      .buscarParaControl({
        clienteId,
        busqueda: this.busqueda().trim(),
        ciudad: this.ciudad() || null,
        desde: this.desde() || null,
        hasta: this.hasta() || null,
      })
      .subscribe({
        next: (items) => {
          this.items.set(items);
          this.searched.set(true);
          this.loading.set(false);
        },
        error: (err: Error) => {
          this.loading.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  protected reset(): void {
    this.clienteControl.setValue('');
    this.busqueda.set('');
    this.ciudad.set('');
    this.desde.set('');
    this.hasta.set('');
    this.items.set([]);
    this.searched.set(false);
    this.clearSelection();
    this.confirmOpen.set(false);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    try {
      localStorage.removeItem(FILTERS_KEY);
    } catch {
      /* ignore */
    }
  }

  protected formatFecha(value?: string): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('es-EC');
  }

  protected guiaSeleccionada(id: number): boolean {
    return this.selectedGuiaIds().has(id);
  }

  protected cotizSeleccionada(id: number): boolean {
    return this.selectedCotizIds().has(id);
  }

  protected toggleGuia(item: GuiaRemision, checked: boolean): void {
    const next = new Set(this.selectedGuiaIds());
    if (checked) {
      next.add(item.id);
    } else {
      next.delete(item.id);
    }
    this.selectedGuiaIds.set(next);
  }

  protected toggleCotiz(cotiz: GuiaCotizacionRef, checked: boolean): void {
    if (!cotiz.id) return;
    const next = new Set(this.selectedCotizIds());
    if (checked) {
      next.add(cotiz.id);
    } else {
      next.delete(cotiz.id);
    }
    this.selectedCotizIds.set(next);
  }

  protected toggleTodos(checked: boolean): void {
    if (!checked) {
      this.clearSelection();
      return;
    }
    this.selectedGuiaIds.set(new Set(this.pendientes().map((item) => item.id)));
  }

  protected pedirConfirmacion(): void {
    if (this.totalSeleccion() === 0) {
      this.errorMessage.set('Seleccione al menos una guía o cotización.');
      return;
    }
    this.errorMessage.set(null);
    this.confirmOpen.set(true);
  }

  protected cancelarConfirmacion(): void {
    this.confirmOpen.set(false);
  }

  protected confirmar(): void {
    const { guias, cotizaciones } = this.seleccionadas();
    this.saving.set(true);
    this.errorMessage.set(null);
    this.api.marcarFacturadas(
      guias.map((item) => item.id),
      cotizaciones.map((item) => item.id),
    ).subscribe({
      next: (mensaje) => {
        this.saving.set(false);
        this.confirmOpen.set(false);
        this.successMessage.set(mensaje);
        this.buscar();
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private clearSelection(): void {
    this.selectedGuiaIds.set(new Set());
    this.selectedCotizIds.set(new Set());
  }

  private persistFilters(): void {
    try {
      localStorage.setItem(
        FILTERS_KEY,
        JSON.stringify({
          clienteId: this.clienteControl.value,
          busqueda: this.busqueda(),
          ciudad: this.ciudad(),
          desde: this.desde(),
          hasta: this.hasta(),
        }),
      );
    } catch {
      /* ignore */
    }
  }

  private restoreFilters(): void {
    try {
      const raw = localStorage.getItem(FILTERS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        clienteId?: string;
        busqueda?: string;
        ciudad?: string;
        desde?: string;
        hasta?: string;
      };
      this.clienteControl.setValue(saved.clienteId ?? '', { emitEvent: false });
      this.busqueda.set(saved.busqueda ?? '');
      this.ciudad.set(saved.ciudad ?? '');
      this.desde.set(saved.desde ?? '');
      this.hasta.set(saved.hasta ?? '');
    } catch {
      /* ignore */
    }
  }
}
