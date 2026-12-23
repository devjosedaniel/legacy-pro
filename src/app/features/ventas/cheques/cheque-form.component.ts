import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChequeTipo } from '../../../core/models/cheque.model';
import { Cliente } from '../../../core/models/cliente.model';
import { Proveedor } from '../../../core/models/proveedor.model';
import { Banco } from '../../../core/models/transferencia.model';
import { BancoService } from '../../../core/services/banco.service';
import { ChequeService } from '../../../core/services/cheque.service';
import { ClienteService } from '../../../core/services/cliente.service';
import { ProveedorService } from '../../../core/services/proveedor.service';
import { fechaParaInput, hoyLocal } from '../../../core/utils/fecha.util';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

@Component({
  selector: 'app-cheque-form',
  imports: [RouterLink, ReactiveFormsModule, SearchSelectComponent],
  templateUrl: './cheque-form.component.html',
  styleUrl: './cheque-form.component.scss',
})
export class ChequeFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ChequeService);
  private readonly clienteService = inject(ClienteService);
  private readonly proveedorService = inject(ProveedorService);
  private readonly bancoService = inject(BancoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly proveedores = signal<Proveedor[]>([]);
  protected readonly bancos = signal<Banco[]>([]);
  protected readonly chequeId = signal<number | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    tipo: ['recibido' as ChequeTipo, Validators.required],
    numero: ['', Validators.required],
    bancoEmisor: ['', Validators.required],
    bancoId: [''],
    clienteId: [''],
    proveedorId: [''],
    girador: [''],
    beneficiario: [''],
    valor: [0, [Validators.required, Validators.min(0.01)]],
    fechaEmision: [hoyLocal(), Validators.required],
    fechaCobro: [hoyLocal(), Validators.required],
    referencia: [''],
    observacion: [''],
  });

  protected readonly clienteOptions = computed((): SearchSelectOption[] =>
    this.clientes()
      .slice()
      .sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'))
      .map((cliente) => ({ value: String(cliente.id), label: cliente.nombres })),
  );

  protected readonly proveedorOptions = computed((): SearchSelectOption[] =>
    this.proveedores()
      .slice()
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((proveedor) => ({ value: String(proveedor.id), label: proveedor.nombre })),
  );

  protected readonly bancoOptions = computed((): SearchSelectOption[] =>
    this.bancos().map((banco) => ({
      value: String(banco.id),
      label: banco.nombre,
      hint: banco.cuenta || undefined,
    })),
  );

  protected readonly esEdicion = computed(() => this.chequeId() != null);
  protected readonly esRecibido = signal(true);

  ngOnInit(): void {
    this.clienteService.list().subscribe({
      next: (clientes) => this.clientes.set(clientes),
      error: () => this.clientes.set([]),
    });
    this.proveedorService.ensureLoaded().subscribe({
      next: (proveedores) => this.proveedores.set(proveedores.filter((p) => p.activo)),
      error: () => this.proveedores.set([]),
    });
    this.bancoService.ensureLoaded().subscribe({
      next: (bancos) => this.bancos.set(bancos),
      error: () => this.bancos.set([]),
    });

    this.form.controls.tipo.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((tipo) => {
      this.esRecibido.set(tipo === 'recibido');
    });

    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.chequeId.set(id);
      this.cargar(id);
    }
  }

  protected onSubmit(): void {
    this.form.markAllAsTouched();
    const raw = this.form.getRawValue();
    if (this.form.invalid) {
      this.errorMessage.set('Complete número, banco emisor, valor y fechas.');
      return;
    }
    if (raw.tipo === 'recibido' && !raw.clienteId && !raw.girador.trim()) {
      this.errorMessage.set('Indique el cliente o el girador del cheque.');
      return;
    }
    if (raw.tipo === 'emitido' && !raw.proveedorId && !raw.beneficiario.trim()) {
      this.errorMessage.set('Indique el proveedor o el beneficiario del cheque.');
      return;
    }
    if (raw.fechaCobro < raw.fechaEmision) {
      this.errorMessage.set('La fecha de cobro no puede ser anterior a la emisión.');
      return;
    }

    const payload = {
      tipo: raw.tipo,
      numero: raw.numero.trim(),
      banco_emisor: raw.bancoEmisor.trim(),
      banco_id: raw.bancoId ? Number(raw.bancoId) : null,
      cliente_id: raw.tipo === 'recibido' && raw.clienteId ? Number(raw.clienteId) : null,
      proveedor_id: raw.tipo === 'emitido' && raw.proveedorId ? Number(raw.proveedorId) : null,
      girador: raw.girador.trim() || null,
      beneficiario: raw.beneficiario.trim() || null,
      valor: Math.round(Number(raw.valor) * 100) / 100,
      fecha_emision: raw.fechaEmision,
      fecha_cobro: raw.fechaCobro,
      referencia: raw.referencia.trim() || null,
      observacion: raw.observacion.trim() || null,
    };

    this.saving.set(true);
    this.errorMessage.set(null);
    const id = this.chequeId();
    const request = id ? this.api.update(id, payload) : this.api.create(payload);
    request.subscribe({
      next: ({ mensaje, cheque }) => {
        this.saving.set(false);
        const destino = cheque.id ? ['/dashboard/ventas/cheques', cheque.id] : ['/dashboard/ventas/cheques'];
        void this.router.navigate(destino, { state: { successMessage: mensaje } });
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private cargar(id: number): void {
    this.loading.set(true);
    this.api.getById(id).subscribe({
      next: (cheque) => {
        if (cheque.estado !== 'cartera') {
          this.loading.set(false);
          this.errorMessage.set('Solo se pueden editar cheques en cartera.');
          return;
        }
        this.form.patchValue({
          tipo: cheque.tipo,
          numero: cheque.numero,
          bancoEmisor: cheque.bancoEmisor,
          bancoId: cheque.bancoId ? String(cheque.bancoId) : '',
          clienteId: cheque.clienteId ? String(cheque.clienteId) : '',
          proveedorId: cheque.proveedorId ? String(cheque.proveedorId) : '',
          girador: cheque.girador,
          beneficiario: cheque.beneficiario,
          valor: cheque.valor,
          fechaEmision: fechaParaInput(cheque.fechaEmision) || hoyLocal(),
          fechaCobro: fechaParaInput(cheque.fechaCobro) || hoyLocal(),
          referencia: cheque.referencia,
          observacion: cheque.observacion,
        });
        this.esRecibido.set(cheque.tipo === 'recibido');
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
