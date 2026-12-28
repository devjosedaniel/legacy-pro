import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FacturaCompraLinea } from '../../../core/models/factura-compra.model';
import { Proveedor } from '../../../core/models/proveedor.model';
import { FacturaCompraService } from '../../../core/services/factura-compra.service';
import { ProveedorService } from '../../../core/services/proveedor.service';

@Component({
  selector: 'app-factura-compra-form',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe],
  templateUrl: './factura-compra-form.component.html',
  styleUrl: './factura-compra-form.component.scss',
})
export class FacturaCompraFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(FacturaCompraService);
  private readonly proveedoresApi = inject(ProveedorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly proveedores = signal<Proveedor[]>([]);
  protected readonly lineas = signal<FacturaCompraLinea[]>([]);
  protected readonly sriId = signal<number | null>(null);
  protected readonly emisor = signal('');

  protected readonly form = this.fb.nonNullable.group({
    proveedorId: ['', Validators.required],
    numero: ['', Validators.required],
    fecha: ['', Validators.required],
    vence: ['', Validators.required],
    subtotal: [0, Validators.required],
    iva: [0],
    total: [0, Validators.required],
    observacion: [''],
  });

  ngOnInit(): void {
    this.proveedoresApi.load().subscribe({
      next: (list) => this.proveedores.set(list.filter((item) => item.activo)),
      error: () => this.proveedores.set([]),
    });

    const sri = Number(this.route.snapshot.queryParamMap.get('sri') || 0);
    if (!sri) return;
    this.sriId.set(sri);
    this.loading.set(true);
    this.api.preparar(sri).subscribe({
      next: (prep) => {
        this.loading.set(false);
        if (prep.yaRegistrada && prep.facturaId) {
          void this.router.navigate(['/dashboard/compras/facturas', prep.facturaId]);
          return;
        }
        this.emisor.set(`${prep.razonSocial} · ${prep.ruc}`);
        this.lineas.set(prep.lineas);
        this.form.patchValue({
          proveedorId: prep.proveedorId ? String(prep.proveedorId) : '',
          numero: prep.numero,
          fecha: prep.fecha,
          vence: prep.fecha,
          subtotal: prep.subtotal,
          iva: prep.iva,
          total: prep.total,
        });
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Completa proveedor, número, fechas y total.');
      return;
    }
    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.errorMessage.set(null);
    this.api
      .crear({
        sri_recibido_id: this.sriId(),
        proveedor_id: Number(raw.proveedorId),
        numero: raw.numero.trim(),
        fecha: raw.fecha,
        vence: raw.vence,
        subtotal: Number(raw.subtotal),
        iva: Number(raw.iva),
        total: Number(raw.total),
        observacion: raw.observacion.trim(),
        detalles: this.lineas(),
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          void this.router.navigate(['/dashboard/compras/facturas', res.factura.id], {
            state: { successMessage: res.mensaje },
          });
        },
        error: (err: Error) => {
          this.saving.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }
}
