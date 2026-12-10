import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  ViewChild,
  forwardRef,
  input,
  signal,
  computed,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface SearchSelectOption {
  value: string;
  label: string;
  hint?: string;
}

@Component({
  selector: 'app-search-select',
  templateUrl: './search-select.component.html',
  styleUrl: './search-select.component.scss',
  host: {
    '[class.search-select-host--open]': 'open()',
  },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchSelectComponent),
      multi: true,
    },
  ],
})
export class SearchSelectComponent implements ControlValueAccessor {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('searchInput') private searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('optionsList') private optionsList?: ElementRef<HTMLUListElement>;

  readonly options = input<SearchSelectOption[]>([]);
  readonly placeholder = input('Seleccionar…');
  readonly searchPlaceholder = input('Buscar…');
  readonly emptyMessage = input('Sin resultados');
  readonly inputId = input('');

  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly disabled = signal(false);
  protected readonly value = signal('');
  protected readonly panelTop = signal(0);
  protected readonly panelLeft = signal(0);
  protected readonly panelWidth = signal(0);

  constructor() {
    const reposition = () => {
      if (this.open()) this.syncPanelPosition();
    };
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    });
  }

  protected readonly selectedOption = computed(() =>
    this.options().find((option) => option.value === this.value()) ?? null,
  );

  protected readonly filteredOptions = computed(() => {
    const term = this.query().trim().toLowerCase();
    if (!term) return this.options();

    return this.options().filter((option) => {
      const label = option.label.toLowerCase();
      const hint = option.hint?.toLowerCase() ?? '';
      return label.includes(term) || hint.includes(term);
    });
  });

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
    if (isDisabled) {
      this.closePanel();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.closePanel();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closePanel();
  }

  protected togglePanel(): void {
    if (this.disabled()) return;

    if (this.open()) {
      this.closePanel();
      return;
    }

    this.open.set(true);
    this.query.set('');
    this.syncPanelPosition();
    this.focusSearch();
  }

  protected onSearchInput(value: string): void {
    this.query.set(value);
    if (!this.open()) {
      this.open.set(true);
    }
  }

  protected selectOption(option: SearchSelectOption): void {
    this.value.set(option.value);
    this.onChange(option.value);
    this.onTouched();
    this.closePanel();
  }

  protected clearSelection(event: MouseEvent): void {
    event.stopPropagation();
    this.value.set('');
    this.onChange('');
    this.onTouched();
    this.query.set('');
  }

  private closePanel(): void {
    this.open.set(false);
    this.query.set('');
    this.onTouched();
  }

  private focusSearch(): void {
    afterNextRender(
      () => {
        this.syncPanelPosition();
        this.scrollToSelected();
        setTimeout(() => {
          this.scrollToSelected();
          this.searchInput?.nativeElement.focus();
        });
      },
      { injector: this.injector },
    );
  }

  private scrollToSelected(): void {
    const list = this.optionsList?.nativeElement;
    if (!list) return;
    const selected = list.querySelector<HTMLElement>('.search-select__option--selected');
    if (!selected) return;
    const row = selected.closest('li') ?? selected;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    list.scrollTop += rowRect.top - listRect.top - list.clientHeight / 2 + rowRect.height / 2;
  }

  private syncPanelPosition(): void {
    const el = this.trigger?.nativeElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    this.panelTop.set(rect.bottom + 6);
    this.panelLeft.set(rect.left);
    this.panelWidth.set(Math.max(rect.width, 220));
  }
}
