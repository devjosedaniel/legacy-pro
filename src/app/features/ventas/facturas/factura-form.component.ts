import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, merge } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Cliente } from '../../../core/models/cliente.model';
import { fechaParaInput, hoyLocal } from '../../../core/utils/fecha.util';
import { padSecuencia } from '../../../core/models/cotizacion.model';
import { GuiaRemision, GuiaRemisionDetalle } from '../../../core/models/guia-remision.model';
import {
  FACTURA_IVA,
  FacturaCreatePayload,
  ProductoVentaItem,
  roundFactura,
} from '../../../core/models/factura.model';
import { ClienteService } from '../../../core/services/cliente.service';
import { FacturaService } from '../../../core/services/factura.service';
import { GuiaRemisionService } from '../../../core/services/guia-remision.service';
import { ProductoVentaService } from '../../../core/services/producto-venta.service';
import { SearchSelectComponent, SearchSelectOption } from '../../../shared/components/search-select/search-select.component';

@Component({
  selector: 'app-factura-form',
  imports: [ReactiveFormsModule, RouterLink, SearchSelectComponent, CurrencyPipe],
  templateUrl: './factura-form.component.html',
  styleUrl: './factura-form.component.scss',
})
export class FacturaFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly clientesApi = inject(ClienteService);
  private readonly productosApi = inject(ProductoVentaService);
  private readonly guiasApi = inject(GuiaRemisionService);
  private readonly api = inject(FacturaService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private hydrating = false;

  protected readonly ivaPct = FACTURA_IVA;
  protected readonly editId = signal<number | null>(null);
  protected readonly loadingEdit = signal(false);
  protected readonly saving = signal(false);
  protected readonly loadingDup = signal(false);
  protected readonly loadingGuia = signal(false);
  protected readonly loadingRef = signal(false);
  protected readonly loadingCotiz = signal(false);
  protected readonly loadingCotizPend = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly padSecuencia = padSecuencia;
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly clienteOptions = signal<SearchSelectOption[]>([]);
  protected readonly productos = signal<ProductoVentaItem[]>([]);
  protected readonly productoOptions = computed((): SearchSelectOption[] =>
    this.productos().map((p) => ({
      value: String(p.id),
      label: p.nombre,
      hint: p.codigo || undefined,
    })),
  );
  protected readonly precios = signal<Array<{ id: number; precio: number }>>([]);
  protected readonly clienteSel = signal<Cliente | null>(null);
  protected readonly guias = signal<Array<{ id: number; numero: string }>>([]);
  protected readonly cotizaciones = signal<Array<{ id: number; secuencia: string }>>([]);
  protected readonly referencias = signal<Array<Record<string, unknown>>>([]);
  protected readonly guiaPreview = signal<Record<string, unknown> | null>(null);
  protected readonly cotizacion = signal<Record<string, unknown> | null>(null);
  protected readonly guiasPendientes = signal<GuiaRemision[]>([]);
  protected readonly guiasSeleccionadas = signal<Set<number>>(new Set());
  protected readonly cotizLote = signal<Array<Record<string, unknown>>>([]);
  protected readonly pendientesModo = signal<'guia' | 'cotiz' | null>(null);
  protected readonly loadingGuiaPend = signal(false);
  protected readonly desglosarGuia = signal(false);
  protected readonly confirmarFecha = signal(false);
  protected readonly totales = signal({
    descuento: 0,
    subtotalIva: 0,
    subtotalIva0: 0,
    subtotal: 0,
    iva: 0,
    total: 0,
  });
  protected readonly guiasPendientesElegibles = computed(() =>
    this.guiasPendientes().filter((g) => this.puedeElegirGuia(g)),
  );
  protected readonly todasPendientesMarcadas = computed(() => {
    const items = this.guiasPendientesElegibles();
    const sel = this.guiasSeleccionadas();
    return items.length > 0 && items.every((g) => sel.has(g.id));
  });
  protected readonly formCotiz = this.fb.group({
    detalles: this.fb.array([]),
  });
  protected readonly formGuia = this.fb.group({
    detalles: this.fb.array([]),
  });
  protected readonly guiaLote = signal<GuiaRemision[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    fecha: [this.hoy(), Validators.required],
    clienteId: ['', Validators.required],
    email: ['', Validators.required],
    credito: [0, [Validators.required, Validators.min(0)]],
    pctIva: [FACTURA_IVA],
    descuento: [0],
    iva: [0],
    subtotal: [0],
    subtotalIva: [0],
    subtotalIva0: [0],
    total: [0],
    duplicar: [''],
    numeroGuia: [''],
    referencia: [''],
    numeroCotiz: [''],
    detalles: this.fb.array([this.crearLinea()]),
    adicionales: this.fb.array([]),
  });

  protected get detalles(): FormArray {
    return this.form.controls.detalles;
  }

  protected get adicionales(): FormArray {
    return this.form.controls.adicionales;
  }

  protected get cotizDetalles(): FormArray {
    return this.formCotiz.controls.detalles as FormArray;
  }

  protected get guiaDetalles(): FormArray {
    return this.formGuia.controls.detalles as FormArray;
  }

  ngOnInit(): void {
    this.form.controls.clienteId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((id) => {
      this.onCliente(id);
    });
    this.clientesApi.list().subscribe({
      next: (clientes) => {
        this.clientes.set(clientes);
        this.clienteOptions.set(
          clientes.map((c) => ({ value: String(c.id), label: c.nombres })),
        );
      },
    });
    this.productosApi.list().subscribe({
      next: (items) => this.productos.set(items),
      error: (err: Error) => this.errorMessage.set(err.message),
    });
    this.detalles.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.calcularTotales();
    });
    this.calcularTotales();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) this.cargarEdicion(id);
  }

  protected asLinea(linea: AbstractControl): FormGroup {
    return linea as FormGroup;
  }

  protected linea(i: number) {
    return this.detalles.at(i);
  }

  protected agregarLinea(): void {
    this.detalles.push(this.crearLinea());
    this.calcularTotales();
  }

  protected quitarLinea(linea: AbstractControl): void {
    const i = this.detalles.controls.indexOf(linea);
    if (i < 0) return;
    this.detalles.removeAt(i);
    if (this.detalles.length === 0) this.agregarLinea();
    else this.recalcularLineas();
  }

  protected agregarAdicional(): void {
    this.adicionales.push(
      this.fb.nonNullable.group({
        nombre: ['', Validators.required],
        valor: ['', Validators.required],
      }),
    );
  }

  protected quitarAdicional(adicional: AbstractControl): void {
    const i = this.adicionales.controls.indexOf(adicional);
    if (i < 0) return;
    this.adicionales.removeAt(i);
  }

  protected onProducto(i: number): void {
    this.aplicarProducto(this.linea(i));
  }

  protected calcularLinea(i: number): void {
    this.syncLinea(this.linea(i));
  }

  protected duplicar(): void {
    const n = this.form.controls.duplicar.value.trim();
    if (!n) return;
    this.loadingDup.set(true);
    this.errorMessage.set(null);
    this.api.porSecuencia(n).subscribe({
      next: (factura) => {
        this.loadingDup.set(false);
        this.form.patchValue({
          fecha: this.hoy(),
          clienteId: String(factura.clienteId || ''),
          email: factura.email,
        });
        this.detalles.clear();
        for (const d of factura.detalles) {
          const linea = this.crearLinea();
          linea.patchValue({
            productoId: d.productoId ? String(d.productoId) : '',
            descripcion: d.descripcion,
            codigoAuxiliar: d.codigoAuxiliar,
            cantidad: d.cantidad,
            precio: d.precio,
            pctDescuento: d.pctDescuento,
            descuento: d.descuento,
            pctIva: d.pctIva || FACTURA_IVA,
            subtotal: d.subtotal,
            iva: d.iva,
            total: d.total,
          });
          this.detalles.push(linea);
        }
        if (this.detalles.length === 0) this.agregarLinea();
        this.recalcularLineas();
        this.adicionales.clear();
        for (const a of factura.adicionales) {
          this.adicionales.push(
            this.fb.nonNullable.group({
              nombre: [a.nombre, Validators.required],
              valor: [a.valor, Validators.required],
            }),
          );
        }
        this.calcularTotales();
      },
      error: (err: Error) => {
        this.loadingDup.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected cargarGuia(): void {
    const n = this.form.controls.numeroGuia.value.trim();
    if (!n) return;
    this.loadingGuia.set(true);
    this.errorMessage.set(null);
    this.api.guia(n).subscribe({
      next: (guia) => {
        this.loadingGuia.set(false);
        this.referencias.set([]);
        this.guiasPendientes.set([]);
        this.guiasSeleccionadas.set(new Set());
        this.pendientesModo.set(null);
        this.guiaPreview.set(guia);
      },
      error: (err: Error) => {
        this.loadingGuia.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected buscarReferencia(): void {
    const n = this.form.controls.referencia.value.trim();
    if (!n) return;
    this.loadingRef.set(true);
    this.errorMessage.set(null);
    this.api.referencia(n).subscribe({
      next: (guias) => {
        this.loadingRef.set(false);
        if (guias.length === 1) {
          this.referencias.set([]);
          this.guiaPreview.set(guias[0]);
        } else {
          this.guiaPreview.set(null);
          this.referencias.set(guias);
        }
      },
      error: (err: Error) => {
        this.loadingRef.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected verGuia(guia: Record<string, unknown>): void {
    this.guiaPreview.set(guia);
    this.referencias.set([]);
  }

  protected aplicarGuia(guia: Record<string, unknown> | null = this.guiaPreview()): void {
    if (!guia) return;
    if (this.esFacturado(guia['facturado'])) {
      this.errorMessage.set('Esta guía ya está facturada. No se agregó a la factura.');
      return;
    }
    const id = Number(guia['id']);
    if (this.guias().some((g) => g.id === id)) return;
    const numero = String(guia['numero_documento'] ?? '');
    const detalle = String(guia['detalle'] ?? '');
    const info = String(guia['informacion'] ?? '');
    const grupos = this.lineasDeGuia(guia, this.desglosarGuia());
    const lineas =
      grupos.length > 0
        ? grupos
        : [{ productoGuia: '', cms: Number(guia['totalcms'] ?? 0), descripcionLinea: '' }];
    for (const grupo of lineas) {
      this.agregarGuiaAFactura({
        id,
        numero,
        detalle,
        info,
        productoGuia: grupo.productoGuia,
        descripcionLinea: grupo.descripcionLinea,
        cms: grupo.cms,
        facturado: false,
      });
    }
  }

  protected listarGuiasPendientes(): void {
    const clienteId = Number(this.form.controls.clienteId.value);
    if (!clienteId) {
      this.errorMessage.set('Selecciona un cliente para ver sus guías pendientes.');
      return;
    }
    this.loadingGuiaPend.set(true);
    this.errorMessage.set(null);
    this.guiaPreview.set(null);
    this.referencias.set([]);
    this.cotizacion.set(null);
    this.cotizLote.set([]);
    this.cotizDetalles.clear();
    this.guiaLote.set([]);
    this.guiaDetalles.clear();
    this.guiasApi.fetchPendientesFacturar({ clienteId, page: 1, pageSize: 80 }).subscribe({
      next: (res) => {
        this.loadingGuiaPend.set(false);
        const pendientes = res.items.filter((g) => !g.facturado && !g.anulado);
        this.pendientesModo.set('guia');
        this.guiasPendientes.set(pendientes);
        this.guiasSeleccionadas.set(new Set());
        if (pendientes.length === 0) {
          this.errorMessage.set('No hay guías pendientes de facturar para este cliente.');
        }
      },
      error: (err: Error) => {
        this.loadingGuiaPend.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected prepararLoteGuias(): void {
    const ids = this.guiasSeleccionadas();
    const seleccionadas = this.guiasPendientes().filter((g) => ids.has(g.id) && this.puedeElegirGuia(g));
    if (seleccionadas.length === 0) {
      this.errorMessage.set('Marca al menos una guía pendiente.');
      return;
    }
    this.errorMessage.set(null);
    this.loadingGuiaPend.set(true);
    forkJoin(seleccionadas.map((g) => this.guiasApi.getById(g.id))).subscribe({
      next: (detalles) => {
        this.loadingGuiaPend.set(false);
        this.guiaLote.set(seleccionadas);
        this.armarLineasGuia(detalles);
        this.scrollAPreparados();
      },
      error: (err: Error) => {
        this.loadingGuiaPend.set(false);
        this.guiaLote.set(seleccionadas);
        this.armarLineasGuia(seleccionadas);
        this.errorMessage.set(err.message || 'No se pudo cargar el detalle de las guías.');
        this.scrollAPreparados();
      },
    });
  }

  protected aplicarItemPrimeraATodas(origen: 'guia' | 'cotiz'): void {
    const lineas = origen === 'guia' ? this.guiaDetalles : this.cotizDetalles;
    if (lineas.length < 2) return;
    const productoId = String(lineas.at(0)?.get('productoId')?.value || '');
    if (!productoId) {
      this.errorMessage.set('Selecciona el ítem de venta en la primera línea.');
      return;
    }
    const precio = this.precios().find((p) => String(p.id) === productoId)?.precio;
    for (let i = 1; i < lineas.length; i++) {
      const patch: { productoId: string; precio?: number } = { productoId };
      if (precio != null) patch.precio = precio;
      lineas.at(i)?.patchValue(patch);
    }
  }

  protected aplicarGuiasPreparadas(): void {
    if (this.guiaDetalles.length === 0) return;
    if (this.formGuia.invalid) {
      this.formGuia.markAllAsTouched();
      this.errorMessage.set('Selecciona el ítem de venta para cada guía, según su información adicional.');
      return;
    }
    let agregadas = 0;
    for (const control of this.guiaDetalles.controls) {
      const v = control.getRawValue() as {
        guiaId: number;
        guiaNumero: string;
        guiaInfo: string;
        detalle: string;
        productoGuia: string;
        descripcionLinea: string;
        productoId: string;
        cantidad: number;
        precio: number;
      };
      const ok = this.agregarGuiaAFactura({
        id: Number(v.guiaId),
        numero: String(v.guiaNumero ?? ''),
        detalle: String(v.detalle ?? ''),
        info: String(v.guiaInfo ?? ''),
        productoGuia: String(v.productoGuia ?? ''),
        descripcionLinea: String(v.descripcionLinea ?? ''),
        cms: Number(v.cantidad ?? 0),
        facturado: false,
        productoId: String(v.productoId ?? ''),
        precio: Number(v.precio ?? 0),
      });
      if (ok) agregadas++;
    }
    this.guiaLote.set([]);
    this.guiaDetalles.clear();
    this.guiasPendientes.set([]);
    this.guiasSeleccionadas.set(new Set());
    this.pendientesModo.set(null);
    this.recalcularLineas();
    if (agregadas === 0) {
      this.errorMessage.set('No se agregó ninguna guía.');
    }
  }

  private agregarGuiaAFactura(guia: {
    id: number;
    numero: string;
    detalle: string;
    info?: string;
    productoGuia?: string;
    descripcionLinea?: string;
    cms: number;
    facturado: boolean;
    productoId?: string;
    precio?: number;
  }): boolean {
    if (!guia.id || guia.facturado) return false;
    this.guias.update((list) => (list.some((g) => g.id === guia.id) ? list : [...list, { id: guia.id, numero: guia.numero }]));
    const vacia = this.detalles.controls.findIndex((c) => !c.get('cantidad')?.value);
    const i = vacia >= 0 ? vacia : this.detalles.length;
    if (vacia < 0) this.agregarLinea();
    const match = guia.productoId
      ? this.productos().find((p) => String(p.id) === String(guia.productoId))
      : undefined;
    const desc = [`GUIA ${Number(guia.numero) || guia.numero}`, guia.detalle, guia.descripcionLinea]
      .map((part) => (part || '').trim())
      .filter(Boolean)
      .join(' | ');
    this.linea(i).patchValue({
      productoId: guia.productoId || '',
      cantidad: guia.cms,
      precio: guia.precio ?? 0,
      pctIva: match && !match.gravaIva ? 0 : FACTURA_IVA,
      codigoAuxiliar: match?.codigo || '',
      descripcion: desc,
    });
    this.calcularLinea(i);
    return true;
  }

  private armarLineasGuia(lote: Array<GuiaRemision | GuiaRemisionDetalle | Record<string, unknown>>): void {
    this.guiaDetalles.clear();
    for (const guia of lote) {
      const id = Number((guia as GuiaRemision).id ?? (guia as Record<string, unknown>)['id'] ?? 0);
      const numero = String(
        (guia as GuiaRemision).numeroDocumento ??
          (guia as Record<string, unknown>)['numero_documento'] ??
          (guia as GuiaRemision).secuencia ??
          '',
      );
      const info = String((guia as GuiaRemision).informacion ?? (guia as Record<string, unknown>)['informacion'] ?? '');
      const detalle = String((guia as GuiaRemision).detalle ?? '');
      const grupos = this.lineasDeGuia(guia, this.desglosarGuia());
      const filas =
        grupos.length > 0
          ? grupos
          : [
              {
                productoGuia: '',
                descripcionLinea: '',
                cms: Number((guia as GuiaRemision).totalCms ?? (guia as Record<string, unknown>)['totalcms'] ?? 0),
              },
            ];
      for (const grupo of filas) {
        const linea = this.fb.nonNullable.group({
          guiaId: [id],
          guiaNumero: [numero],
          guiaInfo: [info],
          detalle: [detalle],
          productoGuia: [grupo.productoGuia],
          descripcionLinea: [grupo.descripcionLinea],
          productoId: ['' as string, Validators.required],
          cantidad: [grupo.cms],
          precio: [0 as number],
        });
        linea.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pid) => {
          const precio = this.precios().find((p) => String(p.id) === String(pid));
          linea.patchValue({ precio: precio?.precio ?? 0 }, { emitEvent: false });
        });
        this.guiaDetalles.push(linea);
      }
    }
  }

  protected lineasDeGuia(
    guia: GuiaRemision | GuiaRemisionDetalle | Record<string, unknown>,
    desglosar: boolean,
  ): Array<{ productoGuia: string; cms: number; descripcionLinea: string }> {
    const raw = guia as Record<string, unknown>;
    const filas: unknown[] = Array.isArray(raw['detalles'])
      ? (raw['detalles'] as unknown[])
      : Array.isArray((guia as GuiaRemisionDetalle).lineas)
        ? (guia as GuiaRemisionDetalle).lineas
        : [];
    const agrupado = new Map<string, { productoGuia: string; cms: number; descripcionLinea: string }>();
    for (const fila of filas) {
      const d = fila as {
        producto?: { id?: number; nombre?: string; sumacms?: number | boolean | string };
        productoId?: number;
        productoNombre?: string;
        producto_id?: number;
        descripcion?: string;
        cantidad?: number;
        ancho?: number;
        alto?: number;
      };
      const sumacms = d.producto?.sumacms;
      if (sumacms === 0 || sumacms === false || sumacms === '0') continue;
      const cms = roundFactura(Number(d.ancho ?? 0) * Number(d.alto ?? 0) * Number(d.cantidad ?? 0));
      if (cms <= 0) continue;
      const nombre = String(d.producto?.nombre ?? d.productoNombre ?? '—');
      const medida =
        Number(d.ancho ?? 0) || Number(d.alto ?? 0) ? `${Number(d.ancho ?? 0)} x ${Number(d.alto ?? 0)}` : '';
      const etiqueta = desglosar && medida ? `${nombre} · ${medida}` : nombre;
      const descripcionLinea = desglosar ? String(d.descripcion ?? '').trim() : '';
      if (desglosar) {
        agrupado.set(`${agrupado.size}-${nombre}`, { productoGuia: etiqueta, cms, descripcionLinea });
        continue;
      }
      const key = String(d.producto?.id ?? d.productoId ?? d.producto_id ?? nombre);
      const prev = agrupado.get(key);
      if (prev) prev.cms = roundFactura(prev.cms + cms);
      else agrupado.set(key, { productoGuia: nombre, cms, descripcionLinea: '' });
    }
    return [...agrupado.values()];
  }

  protected cargarCotizacion(): void {
    const n = this.form.controls.numeroCotiz.value.trim();
    if (!n) return;
    this.loadingCotiz.set(true);
    this.errorMessage.set(null);
    this.api.cotizacion(n).subscribe({
      next: (cotiz) => {
        this.loadingCotiz.set(false);
        this.cotizLote.set([]);
        this.guiasPendientes.set([]);
        this.guiasSeleccionadas.set(new Set());
        this.pendientesModo.set(null);
        this.guiaLote.set([]);
        this.guiaDetalles.clear();
        this.cotizacion.set(cotiz);
        this.armarLineasCotizacion([cotiz]);
      },
      error: (err: Error) => {
        this.loadingCotiz.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected listarCotizPendientes(): void {
    const clienteId = Number(this.form.controls.clienteId.value);
    if (!clienteId) {
      this.errorMessage.set('Selecciona un cliente para ver sus guías pendientes.');
      return;
    }
    this.loadingCotizPend.set(true);
    this.errorMessage.set(null);
    this.cotizacion.set(null);
    this.cotizLote.set([]);
    this.cotizDetalles.clear();
    this.guiaLote.set([]);
    this.guiaDetalles.clear();
    this.guiaPreview.set(null);
    this.referencias.set([]);
    this.guiasApi.fetchPendientesFacturar({ clienteId, page: 1, pageSize: 80 }).subscribe({
      next: (res) => {
        this.loadingCotizPend.set(false);
        const pendientes = res.items.filter((g) => !g.facturado && !g.anulado);
        this.pendientesModo.set('cotiz');
        this.guiasPendientes.set(pendientes);
        this.guiasSeleccionadas.set(new Set());
        if (pendientes.length === 0) {
          this.errorMessage.set('No hay guías pendientes de facturar para este cliente.');
        }
      },
      error: (err: Error) => {
        this.loadingCotizPend.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected guiaMarcada(id: number): boolean {
    return this.guiasSeleccionadas().has(id);
  }

  protected puedeElegirGuia(guia: GuiaRemision): boolean {
    if (guia.facturado || guia.anulado) return false;
    if (this.pendientesModo() === 'guia') {
      return !this.guias().some((item) => item.id === guia.id);
    }
    return guia.cotizacionIds.length > 0;
  }

  protected toggleGuiaPendiente(guia: GuiaRemision, checked: boolean): void {
    if (!this.puedeElegirGuia(guia)) return;
    this.guiasSeleccionadas.update((sel) => {
      const next = new Set(sel);
      if (checked) next.add(guia.id);
      else next.delete(guia.id);
      return next;
    });
  }

  protected toggleTodasPendientes(checked: boolean): void {
    this.guiasSeleccionadas.set(
      checked ? new Set(this.guiasPendientesElegibles().map((g) => g.id)) : new Set(),
    );
  }

  protected prepararLoteCotizaciones(): void {
    const ids = this.guiasSeleccionadas();
    const seleccionadas = this.guiasPendientes().filter((g) => ids.has(g.id) && this.puedeElegirGuia(g));
    const cotizIds = [...new Set(seleccionadas.flatMap((g) => g.cotizacionIds))];
    if (cotizIds.length === 0) {
      this.errorMessage.set('Marca al menos una guía que tenga cotización.');
      return;
    }
    this.loadingCotiz.set(true);
    this.errorMessage.set(null);
    this.api.cotizacionesLote(cotizIds).subscribe({
      next: (rows) => {
        this.loadingCotiz.set(false);
        const lote = rows.filter((row) => !this.esFacturado(row['facturado']));
        const omitidas = cotizIds.length - lote.length;
        if (lote.length === 0) {
          this.errorMessage.set('Ninguna de las cotizaciones seleccionadas se pudo cargar (pueden estar facturadas).');
          return;
        }
        if (omitidas > 0) {
          this.errorMessage.set(`${omitidas} cotización(es) se omitieron porque ya están facturadas o no se encontraron.`);
        }
        this.cotizLote.set(lote);
        this.cotizacion.set(lote.length === 1 ? lote[0] : null);
        this.armarLineasCotizacion(lote);
        this.scrollAPreparados();
      },
      error: (err: Error) => {
        this.loadingCotiz.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected aplicarCotizacion(): void {
    const lote = this.cotizLote().length ? this.cotizLote() : this.cotizacion() ? [this.cotizacion()!] : [];
    if (lote.length === 0 && this.cotizDetalles.length === 0) return;
    if (lote.some((c) => this.esFacturado(c['facturado']))) {
      this.errorMessage.set('Hay cotizaciones ya facturadas. No se agregaron a la factura.');
      return;
    }
    if (this.formCotiz.invalid) {
      this.formCotiz.markAllAsTouched();
      this.errorMessage.set('Selecciona el ítem de venta para cada producto de cada cotización.');
      return;
    }
    const porId = new Map(lote.map((c) => [Number(c['id']), c]));
    let ultimaCotiz = -1;
    for (const control of this.cotizDetalles.controls) {
      const v = control.getRawValue() as {
        cotizacionId: number;
        secuencia: string;
        detalleCotiz: string;
        productoId: string;
        cantidad: number;
        precio: number;
      };
      const cotizId = Number(v.cotizacionId || 0);
      const cotiz = porId.get(cotizId);
      const nota = cotiz?.['nota'] as { numero_documento?: string } | undefined;
      const primera = cotizId !== ultimaCotiz;
      ultimaCotiz = cotizId;
      let desc = '';
      if (primera) {
        desc = nota?.numero_documento ? `Guia ${nota.numero_documento} | ` : '';
        desc += `Cotizacion ${v.secuencia} | ${v.detalleCotiz}`;
      }
      const match = this.productos().find((p) => String(p.id) === String(v.productoId));
      const linea = this.crearLinea();
      linea.patchValue({
        productoId: String(v.productoId),
        descripcion: desc,
        cantidad: Number(v.cantidad ?? 0),
        precio: Number(v.precio ?? 0),
        pctIva: match && !match.gravaIva ? 0 : FACTURA_IVA,
      });
      this.detalles.push(linea);
      this.calcularLinea(this.detalles.length - 1);
      if (primera && cotizId) {
        this.cotizaciones.update((list) =>
          list.some((c) => c.id === cotizId) ? list : [...list, { id: cotizId, secuencia: v.secuencia }],
        );
      }
    }
    this.cotizacion.set(null);
    this.cotizLote.set([]);
    this.guiasPendientes.set([]);
    this.guiasSeleccionadas.set(new Set());
    this.pendientesModo.set(null);
    this.cotizDetalles.clear();
    this.recalcularLineas();
  }

  protected quitarGuia(i: number): void {
    this.guias.update((list) => list.filter((_, idx) => idx !== i));
  }

  protected quitarCotiz(i: number): void {
    this.cotizaciones.update((list) => list.filter((_, idx) => idx !== i));
  }

  protected onSubmit(): void {
    this.errorMessage.set(null);
    const cliente = this.clienteSel();
    const dia = new Date().getDate();
    if (cliente?.maxFechaFact && dia > cliente.maxFechaFact && !this.confirmarFecha()) {
      this.confirmarFecha.set(true);
      this.errorMessage.set(
        'La fecha actual supera el máximo de facturación del cliente. Confirma para continuar.',
      );
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Completa los datos de la factura y al menos una línea.');
      return;
    }
    const lineas = this.detalles.getRawValue() as Array<Record<string, unknown>>;
    if (lineas.some((l) => !l['productoId'] || Number(l['cantidad']) <= 0)) {
      this.errorMessage.set('Cada línea necesita producto y cantidad.');
      return;
    }
    this.saving.set(true);
    const editId = this.editId();
    const payload: FacturaCreatePayload = {
      fecha: this.form.controls.fecha.value,
      cliente_id: Number(this.form.controls.clienteId.value),
      email: this.form.controls.email.value,
      credito: Number(this.form.controls.credito.value) || 0,
      pct_iva: FACTURA_IVA,
      descuento: Number(this.form.controls.descuento.value) || 0,
      iva: Number(this.form.controls.iva.value) || 0,
      subtotal: Number(this.form.controls.subtotal.value) || 0,
      subtotal_iva: Number(this.form.controls.subtotalIva.value) || 0,
      subtotal_iva_0: Number(this.form.controls.subtotalIva0.value) || 0,
      total: Number(this.form.controls.total.value) || 0,
      detalles: lineas.map((l) => ({
        producto_id: Number(l['productoId']),
        descripcion: String(l['descripcion'] ?? ''),
        codigo_auxiliar: String(l['codigoAuxiliar'] ?? ''),
        cantidad: Number(l['cantidad']),
        precio: Number(l['precio']),
        pct_descuento: Number(l['pctDescuento'] || 0),
        descuento: Number(l['descuento'] || 0),
        pct_iva: Number(l['pctIva'] || 0),
        subtotal: Number(l['subtotal'] || 0),
        iva: Number(l['iva'] || 0),
        total: Number(l['total'] || 0),
      })),
      adicionales: (this.adicionales.getRawValue() as Array<{ nombre: string; valor: string }>).filter(
        (a) => a.nombre && a.valor,
      ),
      guias: this.guias().map((g) => ({ id: g.id })),
      cotizaciones: this.cotizaciones().map((c) => ({ id: c.id })),
    };
    const request = editId ? this.api.update(editId, payload) : this.api.create(payload);
    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        void this.router.navigate(['/dashboard/ventas/facturas', res.factura.id]);
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private scrollAPreparados(): void {
    setTimeout(() => {
      document.getElementById('factura-preparados')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  private armarLineasCotizacion(lote: Array<Record<string, unknown>>): void {
    this.cotizDetalles.clear();
    const catalogo = this.productos();
    for (const cotiz of lote) {
      const cms = Array.isArray(cotiz['cms']) ? cotiz['cms'] : [];
      const secuencia = String(cotiz['secuencia'] ?? '');
      const detalle = String(cotiz['detalle'] ?? '');
      const id = Number(cotiz['id'] ?? 0);
      const nota = this.notaCotizacion(cotiz);
      const guiaNumero = nota ? String(nota['numero_documento'] ?? '') : '';
      const guiaInfo = nota ? String(nota['informacion'] ?? '') : '';
      for (const row of cms) {
        const item = row as { producto?: string; cantidad?: number; precio?: number };
        const nombre = String(item.producto ?? '');
        const match = catalogo.find((p) => p.nombre.toLowerCase() === nombre.toLowerCase());
        this.cotizDetalles.push(
          this.fb.nonNullable.group({
            cotizacionId: [id],
            secuencia: [secuencia],
            detalleCotiz: [detalle],
            guiaNumero: [guiaNumero],
            guiaInfo: [guiaInfo],
            producto: [nombre],
            productoId: [match ? String(match.id) : '', Validators.required],
            cantidad: [Number(item.cantidad ?? 0)],
            precio: [Number(item.precio ?? 0)],
          }),
        );
      }
    }
  }

  private cargarEdicion(id: number): void {
    this.editId.set(id);
    this.loadingEdit.set(true);
    this.api.getById(id).subscribe({
      next: (factura) => {
        this.loadingEdit.set(false);
        if (!factura.activa || factura.estado !== 'pendiente') {
          this.errorMessage.set('Solo se puede editar una factura pendiente que no esté generada ni anulada.');
          void this.router.navigate(['/dashboard/ventas/facturas', id]);
          return;
        }
        this.hydrating = true;
        this.form.patchValue({
          fecha: fechaParaInput(factura.fecha),
          clienteId: String(factura.clienteId),
          email: factura.email,
          credito: factura.credito,
        });
        this.detalles.clear();
        for (const d of factura.detalles) {
          const linea = this.crearLinea();
          linea.patchValue(
            {
              productoId: d.productoId ? String(d.productoId) : '',
              descripcion: d.descripcion,
              codigoAuxiliar: d.codigoAuxiliar,
              cantidad: d.cantidad,
              precio: d.precio,
              pctDescuento: d.pctDescuento,
              descuento: d.descuento,
              pctIva: d.pctIva,
              subtotal: d.subtotal,
              iva: d.iva,
              total: d.total,
            },
            { emitEvent: false },
          );
          this.detalles.push(linea);
        }
        if (this.detalles.length === 0) this.agregarLinea();
        this.adicionales.clear();
        for (const a of factura.adicionales) {
          this.adicionales.push(
            this.fb.nonNullable.group({
              nombre: [a.nombre, Validators.required],
              valor: [a.valor, Validators.required],
            }),
          );
        }
        this.guias.set(factura.guias.filter((g) => g.id));
        this.cotizaciones.set(factura.cotizaciones.filter((c) => c.id));
        this.hydrating = false;
        this.recalcularLineas();
      },
      error: (err: Error) => {
        this.loadingEdit.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private onCliente(id: string): void {
    const conservarContacto = this.hydrating;
    if (!conservarContacto) {
      this.confirmarFecha.set(false);
      this.guiasPendientes.set([]);
      this.guiasSeleccionadas.set(new Set());
      this.pendientesModo.set(null);
      this.cotizLote.set([]);
      this.guiaLote.set([]);
      this.guiaDetalles.clear();
    }
    if (!id) {
      if (!conservarContacto) this.clienteSel.set(null);
      return;
    }
    this.clientesApi.getById(Number(id)).subscribe({
      next: (cliente) => {
        this.clienteSel.set(cliente);
        if (!conservarContacto) {
          const emails = [cliente.email3, cliente.email1, cliente.email2, cliente.email4]
            .map((e) => (e || '').trim())
            .filter(Boolean);
          this.form.patchValue({
            email: emails.join(',') || this.form.controls.email.value,
            credito: cliente.credito ?? 0,
          });
        }
        this.productosApi.precios(cliente.id).subscribe({
          next: (precios) => this.precios.set(precios),
          error: () => this.precios.set([]),
        });
      },
      error: () => {
        this.clienteSel.set(this.clientes().find((c) => String(c.id) === id) ?? null);
      },
    });
  }

  private recalcularLineas(): void {
    for (const control of this.detalles.controls) {
      this.syncLinea(control, false);
    }
    this.calcularTotales();
  }

  private aplicarProducto(linea: AbstractControl): void {
    if (!this.lineaActiva(linea)) return;
    const id = Number(linea.get('productoId')?.value);
    const precio = this.precios().find((p) => p.id === id);
    const prod = this.productos().find((p) => p.id === id);
    if (precio) linea.get('precio')?.setValue(precio.precio, { emitEvent: false });
    if (prod) {
      linea.get('pctIva')?.setValue(prod.gravaIva ? FACTURA_IVA : 0, { emitEvent: false });
      if (!linea.get('codigoAuxiliar')?.value) {
        linea.get('codigoAuxiliar')?.setValue(prod.codigo, { emitEvent: false });
      }
    }
    this.syncLinea(linea);
  }

  private syncLinea(linea: AbstractControl, emitTotales = true): void {
    if (!this.lineaActiva(linea)) return;
    const cantidad = Number(linea.get('cantidad')?.value) || 0;
    const precio = Number(linea.get('precio')?.value) || 0;
    const pctDesc = Number(linea.get('pctDescuento')?.value) || 0;
    const pctIva = Number(linea.get('pctIva')?.value) || 0;
    const bruto = cantidad * precio;
    const descuento = roundFactura((bruto * pctDesc) / 100);
    const subtotal = roundFactura(bruto - descuento);
    const iva = roundFactura((subtotal * pctIva) / 100);
    linea.patchValue(
      { descuento, subtotal, iva, total: roundFactura(subtotal + iva) },
      { emitEvent: false },
    );
    if (emitTotales) this.calcularTotales();
  }

  private lineaActiva(linea: AbstractControl): boolean {
    return this.detalles.controls.includes(linea);
  }

  private calcularTotales(): void {
    let subtotal = 0;
    let subtotalIva = 0;
    let subtotalIva0 = 0;
    let descuento = 0;
    for (const control of this.detalles.controls) {
      const v = control.getRawValue() as Record<string, number>;
      descuento += Number(v['descuento'] || 0);
      const subt = roundFactura(Number(v['cantidad'] || 0) * Number(v['precio'] || 0) - Number(v['descuento'] || 0));
      subtotal += subt;
      if (Number(v['pctIva'] || 0) === 0) subtotalIva0 += subt;
      else subtotalIva += subt;
    }
    const iva = roundFactura((subtotalIva * FACTURA_IVA) / 100);
    const next = {
      descuento: roundFactura(descuento),
      subtotalIva: roundFactura(subtotalIva),
      subtotalIva0: roundFactura(subtotalIva0),
      subtotal: roundFactura(subtotal),
      iva,
      total: roundFactura(roundFactura(subtotalIva) + roundFactura(subtotalIva0) + iva),
    };
    this.totales.set(next);
    this.form.patchValue(next, { emitEvent: false });
  }

  private crearLinea() {
    const linea = this.fb.nonNullable.group({
      productoId: ['' as string, Validators.required],
      descripcion: [''],
      codigoAuxiliar: [''],
      cantidad: [0 as number, [Validators.required, Validators.min(0)]],
      precio: [0 as number, [Validators.required, Validators.min(0)]],
      pctDescuento: [0 as number],
      descuento: [0 as number],
      pctIva: [FACTURA_IVA as number],
      subtotal: [0 as number],
      iva: [0 as number],
      total: [0 as number],
    });
    linea.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.aplicarProducto(linea);
    });
    merge(
      linea.controls.cantidad.valueChanges,
      linea.controls.precio.valueChanges,
      linea.controls.pctDescuento.valueChanges,
      linea.controls.pctIva.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncLinea(linea));
    return linea;
  }

  private hoy(): string {
    return hoyLocal();
  }

  protected esFacturado(valor: unknown): boolean {
    return valor === true || valor === 1 || valor === '1';
  }

  protected nombreCliente(obj: Record<string, unknown> | null | undefined): string {
    const cliente = obj?.['cliente'] as { nombres?: string } | undefined;
    return cliente?.nombres || '—';
  }

  protected nombreCalibre(obj: Record<string, unknown> | null | undefined): string {
    const calibre = obj?.['calibre'] as { nombre?: string } | string | undefined;
    if (!calibre) return '—';
    if (typeof calibre === 'string') return calibre || '—';
    return calibre.nombre || '—';
  }

  protected productosGuia(guia: Record<string, unknown> | null): Array<{ nombre: string; cantidad: number; medida: string }> {
    if (!guia || !Array.isArray(guia['detalles'])) return [];
    return guia['detalles'].map((row) => {
      const d = row as {
        producto?: { nombre?: string };
        cantidad?: number;
        ancho?: number;
        alto?: number;
      };
      const ancho = Number(d.ancho ?? 0);
      const alto = Number(d.alto ?? 0);
      return {
        nombre: String(d.producto?.nombre ?? '—'),
        cantidad: Number(d.cantidad ?? 0),
        medida: ancho || alto ? `${ancho} x ${alto}` : '—',
      };
    });
  }

  protected notaCotizacion(cotiz: Record<string, unknown> | null): Record<string, unknown> | null {
    if (!cotiz || !cotiz['nota'] || typeof cotiz['nota'] !== 'object') return null;
    return cotiz['nota'] as Record<string, unknown>;
  }

}
