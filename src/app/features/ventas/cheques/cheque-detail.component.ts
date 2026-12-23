import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Cheque, etiquetaAlertaCheque } from '../../../core/models/cheque.model';
import { Banco } from '../../../core/models/transferencia.model';
import { BancoService } from '../../../core/services/banco.service';
import { ChequeService } from '../../../core/services/cheque.service';
import { formatFecha as formatearFecha, hoyLocal } from '../../../core/utils/fecha.util';
import {
  SearchSelectComponent,
  SearchSelectOption,
} from '../../../shared/components/search-select/search-select.component';

type AccionCheque = 'depositar' | 'cobrar' | 'protestar' | 'endosar' | 'anular' | 'revertir';

@Component({
  selector: 'app-cheque-detail',
  imports: [RouterLink, CurrencyPipe, FormsModule, SearchSelectComponent],
  templateUrl: './cheque-detail.component.html',
  styleUrl: './cheque-detail.component.scss',
})
export class ChequeDetailComponent implements OnInit {
  protected readonly formatFecha = formatearFecha;
  protected readonly etiquetaAlertaCheque = etiquetaAlertaCheque;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ChequeService);
  private readonly bancoService = inject(BancoService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly item = signal<Cheque | null>(null);
  protected readonly bancos = signal<Banco[]>([]);
  protected readonly accion = signal<AccionCheque | null>(null);
  protected readonly fechaAccion = signal(hoyLocal());
  protected readonly bancoDeposito = signal('');
  protected readonly motivo = signal('');
  protected readonly beneficiarioEndoso = signal('');

  protected readonly bancoOptions = computed((): SearchSelectOption[] =>
    this.bancos().map((banco) => ({
      value: String(banco.id),
      label: banco.nombre,
      hint: banco.cuenta || undefined,
    })),
  );

  ngOnInit(): void {
    const message = (history.state as { successMessage?: string } | null)?.successMessage;
    if (message) this.successMessage.set(message);
    this.bancoService.ensureLoaded().subscribe({
      next: (bancos) => this.bancos.set(bancos),
      error: () => this.bancos.set([]),
    });
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.loading.set(false);
      this.errorMessage.set('Cheque no válido.');
      return;
    }
    this.cargar(id);
  }

  protected badgeClass(item: Cheque): string {
    if (item.estado === 'anulado' || item.estado === 'protestado') return 'badge badge--anulado';
    if (item.estado === 'cobrado') return 'badge badge--ok';
    if (item.estado === 'depositado' || item.estado === 'endosado') return 'badge badge--proceso';
    return 'badge badge--pendiente';
  }

  protected abrir(accion: AccionCheque): void {
    this.accion.set(accion);
    this.motivo.set('');
    this.beneficiarioEndoso.set('');
    this.fechaAccion.set(hoyLocal());
    const cheque = this.item();
    this.bancoDeposito.set(cheque?.bancoId ? String(cheque.bancoId) : '');
    this.errorMessage.set(null);
  }

  protected cancelarAccion(): void {
    this.accion.set(null);
  }

  protected confirmar(): void {
    const cheque = this.item();
    const accion = this.accion();
    if (!cheque || !accion) return;

    if ((accion === 'protestar' || accion === 'anular') && this.motivo().trim().length < 5) {
      this.errorMessage.set('Indique un motivo de al menos 5 caracteres.');
      return;
    }
    if (accion === 'endosar' && !this.beneficiarioEndoso().trim()) {
      this.errorMessage.set('Indique a quién se endosa el cheque.');
      return;
    }
    if (accion === 'depositar' && cheque.tipo === 'recibido' && !this.bancoDeposito() && !cheque.bancoId) {
      this.errorMessage.set('Indique el banco de depósito.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);

    const done = {
      next: (mensaje: string) => {
        this.saving.set(false);
        this.accion.set(null);
        this.successMessage.set(mensaje);
        this.cargar(cheque.id);
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.errorMessage.set(err.message);
      },
    };

    if (accion === 'depositar') {
      this.api
        .depositar(cheque.id, {
          fecha: this.fechaAccion(),
          banco_id: this.bancoDeposito() ? Number(this.bancoDeposito()) : cheque.bancoId,
        })
        .subscribe(done);
      return;
    }
    if (accion === 'cobrar') {
      this.api.cobrar(cheque.id, this.fechaAccion()).subscribe(done);
      return;
    }
    if (accion === 'protestar') {
      this.api.protestar(cheque.id, this.motivo().trim()).subscribe(done);
      return;
    }
    if (accion === 'endosar') {
      this.api.endosar(cheque.id, this.beneficiarioEndoso().trim(), this.motivo().trim()).subscribe(done);
      return;
    }
    if (accion === 'anular') {
      this.api.anular(cheque.id, this.motivo().trim()).subscribe(done);
      return;
    }
    this.api.revertir(cheque.id).subscribe(done);
  }

  protected tituloAccion(): string {
    const accion = this.accion();
    if (accion === 'depositar') return 'Marcar como depositado';
    if (accion === 'cobrar') return 'Marcar como cobrado';
    if (accion === 'protestar') return 'Protestar cheque';
    if (accion === 'endosar') return 'Endosar cheque';
    if (accion === 'anular') return 'Anular cheque';
    if (accion === 'revertir') return 'Devolver a cartera';
    return '';
  }

  private cargar(id: number): void {
    this.loading.set(true);
    this.api.getById(id).subscribe({
      next: (cheque) => {
        this.item.set(cheque);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.loading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
