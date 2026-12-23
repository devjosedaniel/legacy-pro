import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BancoService } from '../../../core/services/banco.service';

@Component({
  selector: 'app-banco-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './banco-form.component.html',
  styleUrl: './banco-form.component.scss',
})
export class BancoFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly bancoService = inject(BancoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly isEdit = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  private bancoId: number | null = null;

  protected readonly form = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    cuenta: ['', Validators.required],
    estado: [true],
  });

  protected get pageTitle(): string {
    return this.isEdit() ? 'Editar banco' : 'Nuevo banco';
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || id === 'nuevo') return;

    this.bancoId = Number(id);
    this.isEdit.set(true);
    this.isLoading.set(true);
    this.bancoService.obtener(this.bancoId).subscribe({
      next: (banco) => {
        this.form.patchValue({
          nombre: banco.nombre,
          cuenta: banco.cuenta,
          estado: banco.estado,
        });
        this.isLoading.set(false);
      },
      error: (err: Error) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Completa el nombre del banco y el número de cuenta.');
      return;
    }

    const raw = this.form.getRawValue();
    const payload = {
      nombre: raw.nombre.trim(),
      cuenta: raw.cuenta.trim(),
      estado: raw.estado,
    };

    this.isSaving.set(true);
    this.errorMessage.set(null);
    const req$ =
      this.isEdit() && this.bancoId
        ? this.bancoService.actualizar(this.bancoId, payload)
        : this.bancoService.crear(payload);

    req$.subscribe({
      next: (mensaje) => {
        this.isSaving.set(false);
        void this.router.navigate(['/dashboard/contabilidad/bancos'], {
          state: { successMessage: mensaje },
        });
      },
      error: (err: Error) => {
        this.isSaving.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
