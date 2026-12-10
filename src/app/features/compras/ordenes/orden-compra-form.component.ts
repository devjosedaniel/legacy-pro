import { CurrencyPipe } from '@angular/common';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ORDEN_UNIDADES,
  ORDEN_URGENCIAS,
  OrdenCompra,
  OrdenCompraFormData,
  padOrdenSecuencia,
  parseProveedorEmails,
  puedeEditarOrden,
} from '../../../core/models/orden-compra.model';
import { Product } from '../../../core/models/product.model';
import { OrdenCompraService } from '../../../core/services/orden-compra.service';
import { ProductService } from '../../../core/services/product.service';
import { ProveedorService } from '../../../core/services/proveedor.service';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

@Component({
  selector: 'app-orden-compra-form',
  imports: [ReactiveFormsModule, RouterLink, SearchSelectComponent, CurrencyPipe],
  templateUrl: './orden-compra-form.component.html',
  styleUrl: './orden-compra-form.component.scss',
})
export class OrdenCompraFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly ordenService = inject(OrdenCompraService);
  private readonly proveedorService = inject(ProveedorService);
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly urgencias = ORDEN_URGENCIAS;
  protected readonly unidades = ORDEN_UNIDADES;
  protected readonly padOrdenSecuencia = padOrdenSecuencia;
  protected readonly isSaving = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly editId = signal<number | null>(null);
  protected readonly duplicando = signal(false);
  protected readonly secuencia = signal('');
  protected readonly suggestIndex = signal<number | null>(null);
  protected readonly proveedores = this.proveedorService.all;
  protected readonly productos = this.productService.all;

  protected readonly form = this.fb.nonNullable.group({
    proveedorId: ['', Validators.required],
    fecha: [this.hoy(), Validators.required],
    fechaEntrega: [this.hoy(), Validators.required],
    urgencia: [1, Validators.required],
    observacion: [''],
    usarPrecios: [false],
    detalles: this.fb.array([this.crearLinea()]),
  });

  protected get detalles(): FormArray {
    return this.form.controls.detalles;
  }

  protected lineaGroup(index: number): FormGroup {
    return this.detalles.at(index) as FormGroup;
  }

  protected readonly proveedorOptions = computed((): SearchSelectOption[] =>
    this.proveedores()
      .filter((item) => item.activo)
      .map((item) => ({ value: item.id, label: item.nombre, hint: item.identificador })),
  );

  protected emailsProveedor(): string[] {
    const id = this.form.controls.proveedorId.value;
    const proveedor = this.proveedores().find((item) => item.id === id);
    return parseProveedorEmails(proveedor?.email);
  }

  protected totalOrden(): number {
    if (!this.form.controls.usarPrecios.value) return 0;
    return this.detalles.controls.reduce((sum, control) => {
      const raw = control.getRawValue() as { cantidad: number | null; precio: number | null };
      return sum + Number(raw.cantidad || 0) * Number(raw.precio || 0);
    }, 0);
  }

  ngOnInit(): void {
    this.proveedorService.ensureLoaded().subscribe({
      error: (err: Error) => this.errorMessage.set(err.message),
    });
    this.productService.ensureLoaded().subscribe();

    const id = Number(this.route.snapshot.paramMap.get('id'));
    const duplicar = Number(this.route.snapshot.queryParamMap.get('duplicar'));
    if (id) {
      this.editId.set(id);
      this.cargarOrden(id, false);
      return;
    }
    if (duplicar) {
      this.duplicando.set(true);
      this.cargarOrden(duplicar, true);
    }
  }

  @HostListener('document:click')
  protected cerrarSugerencias(): void {
    this.suggestIndex.set(null);
  }

  protected sugerencias(index: number): Product[] {
    if (this.suggestIndex() !== index) return [];
    const term = String(this.lineaGroup(index).controls['descripcion'].value || '')
      .trim()
      .toLowerCase();
    if (term.length < 2) return [];
    return this.productos()
      .filter((item) => item.activo && item.nombre.toLowerCase().includes(term))
      .slice(0, 8);
  }

  protected onDescripcionInput(index: number, event: Event): void {
    event.stopPropagation();
    this.suggestIndex.set(index);
  }

  protected elegirProducto(index: number, producto: Product, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const group = this.lineaGroup(index);
    group.patchValue({
      descripcion: producto.nombre,
      unidad: this.mapUnidad(producto.unidad),
    });
    this.suggestIndex.set(null);
  }

  protected crearLinea(detalle?: {
    id?: number;
    descripcion?: string;
    cantidad?: number;
    unidad?: string;
    precio?: number;
  }) {
    return this.fb.nonNullable.group({
      id: [detalle?.id ?? 0],
      descripcion: [detalle?.descripcion ?? '', Validators.required],
      cantidad: [(detalle?.cantidad ?? 1) as number | null, [Validators.required, Validators.min(1)]],
      unidad: [detalle?.unidad ?? 'UND', Validators.required],
      precio: [(detalle?.precio ?? 0) as number | null],
    });
  }

  protected agregarLinea(): void {
    this.detalles.push(this.crearLinea());
  }

  protected quitarLinea(index: number): void {
    if (this.detalles.length === 1) return;
    this.detalles.removeAt(index);
  }

  protected onDescripcionEnter(index: number, event: Event): void {
    event.preventDefault();
    if (index === this.detalles.length - 1) {
      this.agregarLinea();
    }
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.detalles.controls.forEach((control) => control.markAllAsTouched());
      this.errorMessage.set('Completa proveedor, fechas y al menos una línea.');
      return;
    }
    if (this.form.controls.fechaEntrega.value < this.form.controls.fecha.value) {
      this.errorMessage.set('La fecha de entrega no puede ser anterior a la fecha de la orden.');
      return;
    }

    const payload = this.toFormData();
    const id = this.editId();
    this.isSaving.set(true);
    this.errorMessage.set(null);
    const request$ = id ? this.ordenService.update(id, payload) : this.ordenService.create(payload);
    request$.subscribe({
      next: ({ orden, mensaje }) => {
        this.isSaving.set(false);
        void this.router.navigate(['/dashboard/compras/ordenes', orden.id], {
          state: { successMessage: mensaje },
        });
      },
      error: (err: Error) => {
        this.isSaving.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private cargarOrden(id: number, duplicar: boolean): void {
    this.loading.set(true);
    this.ordenService.getById(id).subscribe({
      next: (orden) => {
        if (!duplicar && !puedeEditarOrden(orden)) {
          void this.router.navigate(['/dashboard/compras/ordenes', orden.id], {
            state: { successMessage: 'Esta orden ya no se puede editar.' },
          });
          return;
        }
        this.patchOrden(orden, duplicar);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private patchOrden(orden: OrdenCompra, duplicar = false): void {
    this.secuencia.set(duplicar ? '' : orden.secuencia);
    this.form.patchValue({
      proveedorId: orden.proveedorId ? String(orden.proveedorId) : '',
      fecha: duplicar ? this.hoy() : orden.fecha,
      fechaEntrega: duplicar ? this.hoy() : orden.fechaEntrega || orden.fecha,
      urgencia: orden.urgencia,
      observacion: orden.observacion,
      usarPrecios: orden.usarPrecios,
    });
    this.detalles.clear();
    const lineas = orden.detalles.length ? orden.detalles : [];
    lineas.forEach((linea) => {
      this.detalles.push(
        this.crearLinea({
          id: duplicar ? 0 : linea.id,
          descripcion: linea.descripcion,
          cantidad: linea.cantidad,
          unidad: linea.unidad,
          precio: linea.precio,
        }),
      );
    });
    if (this.detalles.length === 0) {
      this.detalles.push(this.crearLinea());
    }
  }

  private mapUnidad(unidad: string): string {
    const raw = (unidad || '').toUpperCase();
    if ((ORDEN_UNIDADES as readonly string[]).includes(raw)) return raw;
    if (raw === 'UNIDAD' || raw === 'UNIDADES' || raw === 'U') return 'UND';
    return 'UND';
  }

  private toFormData(): OrdenCompraFormData {
    const raw = this.form.getRawValue();
    return {
      proveedorId: Number(raw.proveedorId),
      fecha: raw.fecha,
      fechaEntrega: raw.fechaEntrega,
      urgencia: Number(raw.urgencia),
      observacion: raw.observacion.trim(),
      usarPrecios: raw.usarPrecios,
      detalles: raw.detalles.map((linea) => ({
        id: Number(linea.id) || undefined,
        descripcion: linea.descripcion.trim(),
        cantidad: Number(linea.cantidad),
        unidad: linea.unidad.trim() || 'UND',
        precio: raw.usarPrecios ? Number(linea.precio || 0) : 0,
      })),
    };
  }

  private hoy(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
}
