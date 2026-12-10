import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Cxc, padAbonoNumero, padCxc } from '../../../core/models/cxc.model';
import { CxcService } from '../../../core/services/cxc.service';
import { PermisoService } from '../../../core/services/permiso.service';

@Component({
  selector: 'app-cxc-detail',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './cxc-detail.component.html',
  styleUrl: './cxc-detail.component.scss',
})
export class CxcDetailComponent implements OnInit {
  private readonly api = inject(CxcService);
  private readonly route = inject(ActivatedRoute);
  private readonly permisos = inject(PermisoService);

  protected readonly padCxc = padCxc;
  protected readonly padAbonoNumero = padAbonoNumero;
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly cxc = signal<Cxc | null>(null);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.loading.set(false);
      this.errorMessage.set('Cuenta no válida.');
      return;
    }
    this.api.getById(id).subscribe({
      next: (cxc) => {
        this.cxc.set(cxc);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected puedeVerAbono(): boolean {
    return this.permisos.can('abonos');
  }

  protected formatFecha(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('es-EC');
  }
}
