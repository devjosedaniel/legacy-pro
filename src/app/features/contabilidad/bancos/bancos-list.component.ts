import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Banco } from '../../../core/models/banco.model';
import { BancoService } from '../../../core/services/banco.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';

@Component({
  selector: 'app-bancos-list',
  imports: [RouterLink, ConfirmDialogComponent],
  templateUrl: './bancos-list.component.html',
  styleUrl: './bancos-list.component.scss',
})
export class BancosListComponent implements OnInit {
  private readonly bancoService = inject(BancoService);

  protected readonly search = signal('');
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly bancos = signal<Banco[]>([]);
  protected readonly confirmOpen = signal(false);
  protected readonly confirmLoading = signal(false);
  protected readonly pendingDelete = signal<Banco | null>(null);

  protected readonly filtered = computed(() => {
    const query = this.search().toLowerCase().trim();
    if (!query) return this.bancos();
    return this.bancos().filter((banco) =>
      `${banco.nombre} ${banco.cuenta}`.toLowerCase().includes(query),
    );
  });

  protected readonly activos = computed(() => this.bancos().filter((banco) => banco.estado).length);

  ngOnInit(): void {
    const message = (history.state as { successMessage?: string } | null)?.successMessage;
    if (message) {
      this.successMessage.set(message);
      history.replaceState({ ...history.state, successMessage: undefined }, '');
      setTimeout(() => this.successMessage.set(null), 4000);
    }
    this.load();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
  }

  protected confirmDelete(banco: Banco): void {
    this.pendingDelete.set(banco);
    this.confirmOpen.set(true);
  }

  protected onConfirmDelete(): void {
    const banco = this.pendingDelete();
    if (!banco) return;
    this.confirmLoading.set(true);
    this.bancoService.desactivar(banco.id).subscribe({
      next: (mensaje) => {
        this.bancos.update((list) =>
          list.map((item) => (item.id === banco.id ? { ...item, estado: false } : item)),
        );
        this.confirmLoading.set(false);
        this.confirmOpen.set(false);
        this.pendingDelete.set(null);
        this.successMessage.set(mensaje);
        setTimeout(() => this.successMessage.set(null), 4000);
      },
      error: (err: Error) => {
        this.confirmLoading.set(false);
        this.confirmOpen.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }

  protected onCancelDelete(): void {
    this.confirmOpen.set(false);
    this.pendingDelete.set(null);
  }

  private load(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.bancoService.listar().subscribe({
      next: (list) => {
        this.bancos.set(list);
        this.isLoading.set(false);
      },
      error: (err: Error) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.message);
      },
    });
  }
}
