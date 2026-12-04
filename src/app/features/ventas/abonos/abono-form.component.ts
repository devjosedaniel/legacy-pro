import { CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BancoOpcion } from '../../../core/models/abono.model';
import { Cliente } from '../../../core/models/cliente.model';
import { CxcPendiente, padCxc } from '../../../core/models/nota-credito.model';
import { AbonoService } from '../../../core/services/abono.service';
import { ClienteService } from '../../../core/services/cliente.service';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

@Component({
  selector: 'app-abono-form',
  imports: [RouterLink, ReactiveFormsModule, SearchSelectComponent, CurrencyPipe],
  templateUrl: './abono-form.component.html',
  styleUrl: './abono-form.component.scss',
})
export class AbonoFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AbonoService);
  private readonly clienteService = inject(ClienteService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly padCxc = padCxc;
  protected readonly loadingCuentas = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly bancos = signal<BancoOpcion[]>([]);
  protected readonly deuda = signal(0);

  protected readonly form = this.fb.nonNullable.group({
    fecha: [this.hoy(), Validators.required],
    clienteId: ['', Validators.required],
    bancoId: ['', Validators.required],
    cuentas: this.fb.array<ReturnType<AbonoFormComponent['cuentaGroup']>>([]),
  });

  protected readonly clienteOptions = computed((): SearchSelectOption[] =>
    this.clientes()
      .slice()
      .sort((a, b) => a.nombres.localeCompare(b.nombres, 'es'))
      .map((cliente) => ({ value: String(cliente.id), label: cliente.nombres })),
  );

  protected readonly bancoOptions = computed((): SearchSelectOption[] =>
    this.bancos().map((banco) => ({
      value: String(banco.id),
      label: banco.nombre,
      hint: banco.cuenta || undefined,
    })),
  );

  protected get cuentas(): FormArray {
    return this.form.controls.cuentas;
  }

  private readonly tick = signal(0);

  ngOnInit(): void {
    this.clienteService.list().subscribe({
      next: (clientes) => this.clientes.set(clientes),
      error: () => this.clientes.set([]),
    });
    this.api.bancos().subscribe({
      next: (bancos) => this.bancos.set(bancos),
      error: () => this.bancos.set([]),
    });
    this.form.controls.clienteId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((id) => {
      this.onCliente(id);
    });
    this.form.controls.cuentas.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.tick.update((n) => n + 1);
    });
  }

  protected aplicadoTotal(): number {
    this.tick();
    return this.sumarAplicado();
  }

  protected aplicarSaldo(index: number): void {
    const group = this.cuentas.at(index);
    group.patchValue({ valor: Number(group.get('saldo')?.value || 0) });
  }

  protected superaSaldo(index: number): boolean {
    this.tick();
    return this.excedeSaldo(this.cuentas.at(index));
  }

  protected onSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.errorMessage.set('Complete fecha, cliente y banco.');
      return;
    }
    const aplicado = this.sumarAplicado();
    if (aplicado <= 0) {
      this.errorMessage.set('Aplique un valor mayor a cero en al menos una cuenta.');
      return;
    }
    const excesos = this.cuentas.controls
      .filter((ctrl) => this.excedeSaldo(ctrl))
      .map((ctrl) => this.padCxc(ctrl.get('numero')?.value));
    if (excesos.length > 0) {
      this.errorMessage.set(
        'El valor supera el saldo en: ' + excesos.join(', ') + '. Ajuste el recuadro marcado en rojo.',
      );
      return;
    }

    const raw = this.form.getRawValue();
    const detalles = this.cuentas.controls
      .map((ctrl) => ({
        cuenta_id: Number(ctrl.get('cuentaId')?.value),
        valor: Math.round(Number(ctrl.get('valor')?.value || 0) * 100) / 100,
      }))
      .filter((d) => d.valor > 0);

    this.saving.set(true);
    this.errorMessage.set(null);
    this.api
      .create({
        cliente_id: Number(raw.clienteId),
        banco_id: Number(raw.bancoId),
        valor: Math.round(aplicado * 100) / 100,
        fecha: raw.fecha,
        detalles,
      })
      .subscribe({
        next: ({ mensaje, abono }) => {
          this.saving.set(false);
          const destino = abono.id
            ? ['/dashboard/ventas/abonos', abono.id]
            : ['/dashboard/ventas/abonos'];
          void this.router.navigate(destino, { state: { successMessage: mensaje } });
        },
        error: (err: Error) => {
          this.saving.set(false);
          this.errorMessage.set(err.message);
        },
      });
  }

  private onCliente(id: string): void {
    this.cuentas.clear();
    this.deuda.set(0);
    if (!id) return;
    this.loadingCuentas.set(true);
    this.api.cuentasCliente(Number(id)).subscribe({
      next: ({ cuentas, deuda }) => {
        this.deuda.set(deuda);
        cuentas.forEach((cuenta) => this.cuentas.push(this.cuentaGroup(cuenta)));
        this.loadingCuentas.set(false);
      },
      error: (err: Error) => {
        this.loadingCuentas.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  private cuentaGroup(cuenta: CxcPendiente) {
    return this.fb.nonNullable.group({
      cuentaId: [cuenta.id],
      numero: [cuenta.numero],
      fecha: [cuenta.fecha],
      concepto: [cuenta.concepto],
      vence: [cuenta.vence],
      saldo: [cuenta.saldo],
      valor: [0],
    });
  }

  private excedeSaldo(ctrl: { get: (name: string) => { value: unknown } | null }): boolean {
    const valor = Number(ctrl.get('valor')?.value || 0);
    const saldo = Number(ctrl.get('saldo')?.value || 0);
    return valor > saldo + 0.001;
  }

  private sumarAplicado(): number {
    return this.cuentas.controls.reduce((sum, ctrl) => sum + Number(ctrl.get('valor')?.value || 0), 0);
  }

  private hoy(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
