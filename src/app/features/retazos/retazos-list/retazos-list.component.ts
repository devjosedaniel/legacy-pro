import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  MovementDirection,
} from '../../../core/models/movement.model';
import {
  RETAZO_ESTADO_LABELS,
  RETAZO_HISTORIAL_EVENTO_LABELS,
  RETAZO_ORIGEN_LABELS,
  Retazo,
  RetazoCargaRow,
  RetazoEstado,
  RetazoHistorialEvento,
  RetazoHistorialItem,
} from '../../../core/models/retazo.model';
import { CalibreService } from '../../../core/services/calibre.service';
import { ProductService } from '../../../core/services/product.service';
import { RetazoService } from '../../../core/services/retazo.service';
import { parseRetazosCsv } from '../../../core/utils/retazo-csv.parser';
import { formatDimensionCm } from '../../../core/utils/dimensions.util';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

const PAGE_SIZE = 25;
const FILTERS_STORAGE_KEY = 'inv.inventario.retazos.filters';

type RetazosViewTab = 'retazos' | 'movimientos';

const RETAZO_ESTADOS: RetazoEstado[] = ['disponible', 'consumido', 'inactivo'];
const HISTORIAL_EVENTOS: RetazoHistorialEvento[] = ['creacion', 'consumo'];

interface RetazosSavedFilters {
  search?: string;
  calibreId?: string;
  productId?: string;
  estado?: RetazoEstado | 'all';
  fechaDesde?: string;
  fechaHasta?: string;
  page?: number;
  viewTab?: RetazosViewTab;
  historialEvento?: RetazoHistorialEvento | 'all';
  historialPage?: number;
}

@Component({
  selector: 'app-retazos-list',
  imports: [RouterLink, ReactiveFormsModule, FormsModule, PaginationComponent],
  templateUrl: './retazos-list.component.html',
  styleUrl: './retazos-list.component.scss',
})
export class RetazosListComponent implements OnInit {
  private readonly retazoService = inject(RetazoService);
  private readonly productService = inject(ProductService);
  private readonly calibreService = inject(CalibreService);
  private readonly fb = inject(FormBuilder);

  protected readonly retazoEstadoLabels = RETAZO_ESTADO_LABELS;
  protected readonly retazoOrigenLabels = RETAZO_ORIGEN_LABELS;
  protected readonly historialEventoLabels = RETAZO_HISTORIAL_EVENTO_LABELS;

  protected readonly viewTab = signal<RetazosViewTab>('retazos');

  protected readonly search = signal('');
  protected readonly calibreFilter = signal('');
  protected readonly productFilter = signal('');
  protected readonly estadoFilter = signal<RetazoEstado | 'all'>('disponible');
  protected readonly fechaDesde = signal('');
  protected readonly fechaHasta = signal('');
  protected readonly retazos = signal<Retazo[]>([]);
  protected readonly total = signal(0);
  /** Suma de ancho × alto de todos los retazos del producto filtrado. Null si no hay producto. */
  protected readonly totalCm2 = signal<number | null>(null);
  protected readonly totalProductoId = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly searched = signal(false);

  protected readonly previewRows = signal<RetazoCargaRow[]>([]);
  protected readonly parseErrors = signal<{ linea: number; mensaje: string }[]>([]);
  protected readonly importErrors = signal<{ linea: number; mensaje: string }[]>([]);
  protected readonly isImporting = signal(false);
  protected readonly selectedFileName = signal('');
  protected readonly isSavingManual = signal(false);
  protected readonly manualSuccess = signal<string | null>(null);
  protected readonly productsLoaded = signal(false);

  protected readonly historial = signal<RetazoHistorialItem[]>([]);
  protected readonly historialTotal = signal(0);
  protected readonly historialPage = signal(1);
  protected readonly historialEventoFilter = signal<RetazoHistorialEvento | 'all'>('all');
  protected readonly loadingHistorial = signal(false);
  protected readonly historialLoaded = signal(false);

  protected readonly productos = computed(() =>
    this.productService
      .planchas()
      .slice()
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  );

  protected readonly calibresDisponibles = this.calibreService.all;

  protected readonly productosFiltrados = computed(() => {
    const calibreId = this.calibreFilter();
    const selectedId = this.productFilter();
    return this.productos().filter((product) => {
      if (selectedId && product.id === selectedId) return true;
      if (!calibreId) return true;
      return product.plancha?.calibreId === calibreId;
    });
  });

  protected readonly totalProductoNombre = computed(() => {
    const id = this.totalProductoId();
    if (!id) return '';
    return this.productService.getById(id)?.nombre ?? '';
  });

  protected readonly hasActiveFilters = computed(
    () =>
      !!this.search().trim() ||
      !!this.calibreFilter() ||
      !!this.productFilter() ||
      !!this.fechaDesde() ||
      !!this.fechaHasta() ||
      this.estadoFilter() !== 'disponible',
  );

  protected readonly manualForm = this.fb.nonNullable.group({
    productId: ['', Validators.required],
    ancho: [null as number | null, [Validators.required, Validators.min(0.01)]],
    alto: [null as number | null, [Validators.required, Validators.min(0.01)]],
    codigo: [''],
    notas: [''],
  });

  protected readonly csvTemplate = `codigo,sku,ancho,alto,notas
,DEMO-KODAK-114-80X10670,25,50,Sobrante de montaje
RTZ-2025-000100,DEMO-NYLO-112-67X100,30,40,`;

  ngOnInit(): void {
    const savedPage = this.restoreFilters();

    this.calibreService.ensureLoaded().subscribe({
      error: (err: Error) => this.errorMessage.set(err.message),
    });

    this.productService.ensureLoaded().subscribe({
      next: () => {
        this.productsLoaded.set(true);
        this.loadPage(savedPage);
        if (this.viewTab() === 'movimientos') {
          this.loadHistorialPage(this.historialPage());
        }
      },
      error: (err: Error) => this.errorMessage.set(err.message),
    });
  }

  protected onSearchInput(value: string): void {
    this.search.set(value);
    this.persistFilters(this.page());
  }

  protected onEstadoChange(value: string): void {
    this.estadoFilter.set(value as RetazoEstado | 'all');
    this.loadPage(1);
  }

  protected onCalibreFilterChange(value: string): void {
    this.calibreFilter.set(value);
    const productId = this.productFilter();
    if (productId) {
      const product = this.productService.getById(productId);
      if (value && product?.plancha?.calibreId !== value) {
        this.productFilter.set('');
      }
    }
    this.persistFilters(this.page());
  }

  protected onFechaDesde(value: string): void {
    this.fechaDesde.set(value);
    this.persistFilters(this.page());
  }

  protected onFechaHasta(value: string): void {
    this.fechaHasta.set(value);
    this.persistFilters(this.page());
  }

  protected onProductFilterChange(value: string): void {
    this.productFilter.set(value);
    if (value) {
      const product = this.productService.getById(value);
      if (product?.plancha?.calibreId && !this.calibreFilter()) {
        this.calibreFilter.set(product.plancha.calibreId);
      }
    }
    this.persistFilters(this.page());
  }

  protected clearFilters(): void {
    this.search.set('');
    this.calibreFilter.set('');
    this.productFilter.set('');
    this.estadoFilter.set('disponible');
    this.fechaDesde.set('');
    this.fechaHasta.set('');
    this.clearPersistedFilters();
    this.loadPage(1);
  }

  protected buscar(): void {
    this.loadPage(1);
  }

  protected onPageChange(next: number): void {
    this.loadPage(next);
  }

  protected onHistorialPageChange(next: number): void {
    this.loadHistorialPage(next);
  }

  protected switchTab(tab: RetazosViewTab): void {
    this.viewTab.set(tab);
    this.persistFilters(this.page());
    if (tab === 'movimientos' && !this.historialLoaded()) {
      this.loadHistorialPage(1);
    }
  }

  protected onHistorialEventoChange(value: string): void {
    this.historialEventoFilter.set(value as RetazoHistorialEvento | 'all');
    this.loadHistorialPage(1);
  }

  protected formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  protected formatDimension(value: number): string {
    return formatDimensionCm(value);
  }

  protected formatArea(value: number): string {
    return `${value.toLocaleString('es-ES', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })} cm²`;
  }

  protected direccionLabel(direccion?: MovementDirection): string {
    if (direccion === 'subida') return 'Subida — ingreso de retazo';
    if (direccion === 'bajada') return 'Bajada — consumo de retazo';
    return '—';
  }

  private persistFilters(page: number): void {
    const payload: RetazosSavedFilters = {
      search: this.search(),
      calibreId: this.calibreFilter(),
      productId: this.productFilter(),
      estado: this.estadoFilter(),
      fechaDesde: this.fechaDesde(),
      fechaHasta: this.fechaHasta(),
      page,
      viewTab: this.viewTab(),
      historialEvento: this.historialEventoFilter(),
      historialPage: this.historialPage(),
    };
    const hasSomething =
      !!payload.search?.trim() ||
      !!payload.calibreId ||
      !!payload.productId ||
      !!payload.fechaDesde ||
      !!payload.fechaHasta ||
      payload.estado !== 'disponible' ||
      page > 1 ||
      payload.viewTab === 'movimientos' ||
      (payload.historialEvento && payload.historialEvento !== 'all') ||
      (payload.historialPage ?? 1) > 1;

    try {
      if (!hasSomething) {
        localStorage.removeItem(FILTERS_STORAGE_KEY);
        return;
      }
      localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore quota / private mode */
    }
  }

  private restoreFilters(): number {
    try {
      const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
      if (!raw) return 1;

      const saved = JSON.parse(raw) as RetazosSavedFilters;
      this.search.set(saved.search ?? '');
      this.calibreFilter.set(saved.calibreId ?? '');
      this.productFilter.set(saved.productId ?? '');
      this.fechaDesde.set(this.fechaValida(saved.fechaDesde));
      this.fechaHasta.set(this.fechaValida(saved.fechaHasta));

      const estado = saved.estado;
      if (estado === 'all' || (estado && RETAZO_ESTADOS.includes(estado))) {
        this.estadoFilter.set(estado ?? 'disponible');
      }

      if (saved.viewTab === 'retazos' || saved.viewTab === 'movimientos') {
        this.viewTab.set(saved.viewTab);
      }

      const evento = saved.historialEvento;
      if (evento === 'all' || (evento && HISTORIAL_EVENTOS.includes(evento))) {
        this.historialEventoFilter.set(evento ?? 'all');
      }

      const historialPage = Number(saved.historialPage);
      this.historialPage.set(
        Number.isFinite(historialPage) && historialPage > 0 ? historialPage : 1,
      );

      const page = Number(saved.page);
      return Number.isFinite(page) && page > 0 ? page : 1;
    } catch {
      return 1;
    }
  }

  private rangoFechasValido(): boolean {
    const desde = this.fechaDesde();
    const hasta = this.fechaHasta();
    if (desde && hasta && desde > hasta) {
      this.errorMessage.set('La fecha desde no puede ser posterior a la fecha hasta.');
      return false;
    }
    return true;
  }

  private fechaValida(value: string | undefined): string {
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  }

  private clearPersistedFilters(): void {
    try {
      localStorage.removeItem(FILTERS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  private loadPage(page: number): void {
    if (!this.rangoFechasValido()) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.searched.set(true);

    this.retazoService
      .fetchPage({
        page,
        pageSize: PAGE_SIZE,
        codigo: this.search().trim() || undefined,
        calibreId: this.calibreFilter() || undefined,
        productId: this.productFilter() || undefined,
        estado: this.estadoFilter(),
        desde: this.fechaDesde() || undefined,
        hasta: this.fechaHasta() || undefined,
      })
      .subscribe({
        next: (res) => {
          const productId = this.productFilter();
          this.retazos.set(res.items);
          this.total.set(res.total);
          this.page.set(res.page);
          this.totalProductoId.set(productId);
          this.totalCm2.set(productId && res.totalAreaCm2 != null ? res.totalAreaCm2 : null);
          this.isLoading.set(false);
          this.persistFilters(res.page);
        },
        error: (err: Error) => {
          this.isLoading.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  protected loadHistorialPage(page: number): void {
    this.loadingHistorial.set(true);
    this.errorMessage.set(null);

    this.retazoService
      .fetchHistorial({
        page,
        pageSize: PAGE_SIZE,
        evento: this.historialEventoFilter(),
        codigo: this.search().trim() || undefined,
        productId: this.productFilter() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.historial.set(res.items);
          this.historialTotal.set(res.total);
          this.historialPage.set(res.page);
          this.loadingHistorial.set(false);
          this.historialLoaded.set(true);
          this.persistFilters(this.page());
        },
        error: (err: Error) => {
          this.loadingHistorial.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.selectedFileName.set(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      this.processCsvText(text);
    };
    reader.readAsText(file);
    input.value = '';
  }

  protected loadTemplate(): void {
    this.processCsvText(this.csvTemplate);
    this.selectedFileName.set('plantilla-ejemplo.csv');
  }

  protected downloadTemplate(): void {
    const blob = new Blob([this.csvTemplate], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'plantilla-retazos.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected importar(): void {
    const rows = this.previewRows();
    if (rows.length === 0) {
      this.errorMessage.set('No hay filas válidas para importar.');
      return;
    }

    this.isImporting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.importErrors.set([]);

    this.retazoService.cargaInicial(rows).subscribe({
      next: (result) => {
        this.isImporting.set(false);
        this.importErrors.set(result.errores);
        this.successMessage.set(result.mensaje);

        if (result.totalCreados > 0) {
          this.loadPage(1);
          this.previewRows.set([]);
          this.selectedFileName.set('');
        }

        if (result.totalCreados === 0 && result.totalErrores > 0) {
          this.errorMessage.set('No se pudo cargar ningún retazo. Revisa los errores.');
        }
      },
      error: (err: Error) => {
        this.isImporting.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected clearPreview(): void {
    this.previewRows.set([]);
    this.parseErrors.set([]);
    this.importErrors.set([]);
    this.selectedFileName.set('');
  }

  protected submitManual(): void {
    if (this.manualForm.invalid) {
      this.manualForm.markAllAsTouched();
      return;
    }

    const raw = this.manualForm.getRawValue();
    this.isSavingManual.set(true);
    this.manualSuccess.set(null);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.retazoService
      .create({
        productId: raw.productId,
        ancho: raw.ancho!,
        alto: raw.alto!,
        codigo: raw.codigo.trim() || undefined,
        notas: raw.notas.trim() || undefined,
      })
      .subscribe({
        next: (retazo) => {
          this.isSavingManual.set(false);
          this.manualSuccess.set(`Retazo ${retazo.codigo} registrado correctamente.`);
          this.manualForm.patchValue({ ancho: null, alto: null, codigo: '', notas: '' });
          this.search.set(retazo.codigo);
          this.loadPage(1);
        },
        error: (err: Error) => {
          this.isSavingManual.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  protected updateEstado(retazo: Retazo, estado: RetazoEstado): void {
    this.retazoService.updateEstado(retazo.id, estado).subscribe({
      next: () => {
        this.loadPage(this.page());
        if (this.historialLoaded()) {
          this.loadHistorialPage(this.historialPage());
        }
      },
      error: (err: Error) => this.errorMessage.set(err.message),
    });
  }

  private processCsvText(text: string): void {
    const result = parseRetazosCsv(text);
    this.previewRows.set(result.rows);
    this.parseErrors.set(result.errores);
    this.importErrors.set([]);
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }
}
