import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Abono } from '../../../core/models/abono.model';
import { Cheque, etiquetaAlertaCheque } from '../../../core/models/cheque.model';
import { CotizacionListItem } from '../../../core/models/cotizacion.model';
import { Cxc, padCxc } from '../../../core/models/cxc.model';
import { FacturaEstadisticas, FacturaListItem, FacturaMesSerie } from '../../../core/models/factura.model';
import { GuiaRemision } from '../../../core/models/guia-remision.model';
import { AbonoService } from '../../../core/services/abono.service';
import { AuthService } from '../../../core/services/auth.service';
import { ChequeService } from '../../../core/services/cheque.service';
import { CotizacionService } from '../../../core/services/cotizacion.service';
import { CxcService } from '../../../core/services/cxc.service';
import { FacturaService } from '../../../core/services/factura.service';
import { GuiaRemisionService } from '../../../core/services/guia-remision.service';
import { PermisoService } from '../../../core/services/permiso.service';
import { formatFecha, hoyLocal, parseFecha } from '../../../core/utils/fecha.util';

interface StatCard {
  label: string;
  value: string;
  change: string;
  trend: 'up' | 'down' | 'neutral';
  icon: string;
  color: string;
  route: string;
}

interface ActivityItem {
  id: string;
  tipo: 'factura' | 'abono' | 'cotizacion';
  titulo: string;
  detalle: string;
  valor: number;
  fecha: string;
  route: string;
}

interface AlertItem {
  id: string;
  tipo: 'cxc' | 'cheque' | 'guia' | 'sri';
  titulo: string;
  detalle: string;
  route: string;
  urgente: boolean;
}

@Component({
  selector: 'app-ventas-resumen',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './ventas-resumen.component.html',
  styleUrl: './ventas-resumen.component.scss',
})
export class VentasResumenComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly permisos = inject(PermisoService);
  private readonly facturasApi = inject(FacturaService);
  private readonly cxcApi = inject(CxcService);
  private readonly guiasApi = inject(GuiaRemisionService);
  private readonly chequesApi = inject(ChequeService);
  private readonly abonosApi = inject(AbonoService);
  private readonly cotizacionesApi = inject(CotizacionService);

  protected readonly user = this.auth.user;
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly todayKey = hoyLocal();

  protected readonly statsFactura = signal<FacturaEstadisticas>({ diaria: 0, mes: 0 });
  protected readonly serieMeses = signal<FacturaMesSerie[]>([]);
  protected readonly cxcSaldo = signal(0);
  protected readonly cxcVencido = signal(0);
  protected readonly guiasPendientes = signal(0);
  protected readonly chequesAvisoCantidad = signal(0);
  protected readonly chequesAvisoValor = signal(0);

  protected readonly facturas = signal<FacturaListItem[]>([]);
  protected readonly abonos = signal<Abono[]>([]);
  protected readonly cotizaciones = signal<CotizacionListItem[]>([]);
  protected readonly cxcVencidas = signal<Cxc[]>([]);
  protected readonly chequesAlerta = signal<Cheque[]>([]);
  protected readonly guias = signal<GuiaRemision[]>([]);
  protected readonly facturasSri = signal<FacturaListItem[]>([]);

  protected get firstName(): string {
    return this.user()?.name?.split(' ')[0] ?? 'Usuario';
  }

  protected readonly today = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  protected readonly ejeFacturacion = computed(() => {
    const maxValor = Math.max(...this.serieMeses().map((mes) => mes.valor), 0);
    const max = this.escalaEje(maxValor);
    return {
      max,
      maxLabel: this.moneyEje(max),
      medioLabel: this.moneyEje(max / 2),
    };
  });

  protected readonly barrasMeses = computed(() => {
    const serie = this.serieMeses();
    const max = this.ejeFacturacion().max;
    const mesActual = this.todayKey.slice(0, 7);
    return serie.map((item) => ({
      ...item,
      etiqueta: this.etiquetaMes(item.anio, item.mes),
      nombre: this.nombreMes(item.anio, item.mes),
      valorCorto: this.moneyEje(item.valor),
      altoPct: item.valor <= 0 ? 0 : Math.max(3, (item.valor / max) * 100),
      actual: item.clave === mesActual,
      titulo: `${this.nombreMes(item.anio, item.mes)}: ${this.money(item.valor)} en ${item.cantidad} factura${item.cantidad === 1 ? '' : 's'}`,
    }));
  });

  protected readonly picoFacturacion = computed(() => {
    const conVenta = this.serieMeses().filter((mes) => mes.valor > 0);
    if (!conVenta.length) return null;
    const pico = conVenta.reduce((mejor, mes) => (mes.valor > mejor.valor ? mes : mejor));
    return {
      ...pico,
      nombre: this.nombreMes(pico.anio, pico.mes),
    };
  });

  protected readonly carteraChart = computed(() => {
    const vencido = Math.max(this.cxcVencido(), 0);
    const saldo = Math.max(this.cxcSaldo(), 0);
    const vigente = Math.max(saldo - vencido, 0);
    const total = vigente + vencido;
    const radio = 42;
    const circ = 2 * Math.PI * radio;
    const vencidoLen = total > 0 ? (vencido / total) * circ : 0;
    return {
      vigente,
      vencido,
      total,
      radio,
      circ,
      vencidoLen,
      vigenteLen: Math.max(circ - vencidoLen, 0),
    };
  });

  protected readonly stats = computed((): StatCard[] => {
    const cards: StatCard[] = [];
    if (this.permisos.can('facturas')) {
      cards.push({
        label: 'Facturado hoy',
        value: this.money(this.statsFactura().diaria),
        change: `Mes: ${this.money(this.statsFactura().mes)}`,
        trend: this.statsFactura().diaria > 0 ? 'up' : 'neutral',
        icon: '🧾',
        color: '#4f46e5',
        route: '/dashboard/ventas/facturas',
      });
    }
    if (this.permisos.can('cxc')) {
      cards.push({
        label: 'Por cobrar',
        value: this.money(this.cxcSaldo()),
        change:
          this.cxcVencido() > 0
            ? `Vencido: ${this.money(this.cxcVencido())}`
            : 'Sin saldos vencidos',
        trend: this.cxcVencido() > 0 ? 'down' : 'up',
        icon: '💳',
        color: '#10b981',
        route: '/dashboard/ventas/cxc',
      });
    }
    if (this.permisos.can('guias-pendientes-facturar')) {
      cards.push({
        label: 'Guías por facturar',
        value: String(this.guiasPendientes()),
        change: this.guiasPendientes() > 0 ? 'Pendientes de facturar' : 'Al día',
        trend: this.guiasPendientes() > 0 ? 'down' : 'up',
        icon: '📦',
        color: '#06b6d4',
        route: '/dashboard/ventas/guias-pendientes-facturar',
      });
    }
    if (this.permisos.can('cheques')) {
      cards.push({
        label: 'Cheques por depositar',
        value: String(this.chequesAvisoCantidad()),
        change:
          this.chequesAvisoCantidad() > 0
            ? this.money(this.chequesAvisoValor())
            : 'Nada vencido ni para hoy',
        trend: this.chequesAvisoCantidad() > 0 ? 'down' : 'up',
        icon: '🏦',
        color: '#f59e0b',
        route: '/dashboard/ventas/cheques',
      });
    }
    return cards;
  });

  protected readonly recentActivity = computed((): ActivityItem[] => {
    const items: ActivityItem[] = [];
    if (this.permisos.can('facturas')) {
      for (const factura of this.facturas()) {
        items.push({
          id: `f-${factura.id}`,
          tipo: 'factura',
          titulo: factura.clienteNombre || 'Factura',
          detalle: `${factura.numeroDocumento || 'Sin número'} · Factura`,
          valor: factura.total,
          fecha: factura.fecha,
          route: `/dashboard/ventas/facturas/${factura.id}`,
        });
      }
    }
    if (this.permisos.can('abonos')) {
      for (const abono of this.abonos()) {
        items.push({
          id: `a-${abono.id}`,
          tipo: 'abono',
          titulo: abono.clienteNombre || 'Abono',
          detalle: `${abono.numero ?? '—'} · Abono`,
          valor: abono.valor,
          fecha: abono.fecha,
          route: `/dashboard/ventas/abonos/${abono.id}`,
        });
      }
    }
    if (this.permisos.can('cotizaciones')) {
      for (const cotizacion of this.cotizaciones()) {
        items.push({
          id: `c-${cotizacion.id}`,
          tipo: 'cotizacion',
          titulo: cotizacion.clienteNombre || 'Cotización',
          detalle: `${cotizacion.secuencia} · Cotización`,
          valor: cotizacion.valorTotal,
          fecha: cotizacion.fecha,
          route: `/dashboard/ventas/cotizaciones/${cotizacion.id}`,
        });
      }
    }
    return items
      .sort((a, b) => this.fechaMs(b.fecha) - this.fechaMs(a.fecha))
      .slice(0, 8);
  });

  protected readonly alertas = computed((): AlertItem[] => {
    const items: AlertItem[] = [];
    if (this.permisos.can('cxc')) {
      for (const cuenta of this.cxcVencidas()) {
        items.push({
          id: `cxc-${cuenta.id}`,
          tipo: 'cxc',
          titulo: cuenta.clienteNombre || 'Cuenta por cobrar',
          detalle: `${padCxc(cuenta.numero)} · vence ${formatFecha(cuenta.vence)} · ${this.money(cuenta.saldo)}`,
          route: `/dashboard/ventas/cxc/${cuenta.id}`,
          urgente: true,
        });
      }
    }
    if (this.permisos.can('cheques')) {
      for (const cheque of this.chequesAlerta()) {
        items.push({
          id: `ch-${cheque.id}`,
          tipo: 'cheque',
          titulo: `Cheque ${cheque.numero}`,
          detalle: `${cheque.contraparte || cheque.bancoEmisor} · ${etiquetaAlertaCheque(cheque)} · ${this.money(cheque.valor)}`,
          route: `/dashboard/ventas/cheques/${cheque.id}`,
          urgente: cheque.alerta === 'vencido' || cheque.alerta === 'hoy',
        });
      }
    }
    if (this.permisos.can('guias-pendientes-facturar')) {
      for (const guia of this.guias()) {
        items.push({
          id: `g-${guia.id}`,
          tipo: 'guia',
          titulo: guia.clienteNombre || 'Guía',
          detalle: `Guía ${guia.secuencia} · ${formatFecha(guia.fecha)}`,
          route: '/dashboard/ventas/guias-pendientes-facturar',
          urgente: false,
        });
      }
    }
    if (this.permisos.can('facturas')) {
      for (const factura of this.facturasSri()) {
        items.push({
          id: `sri-${factura.id}`,
          tipo: 'sri',
          titulo: factura.clienteNombre || 'Factura',
          detalle: `${factura.numeroDocumento || 'Sin número'} · pendiente SRI`,
          route: `/dashboard/ventas/facturas/${factura.id}`,
          urgente: false,
        });
      }
    }
    return items.slice(0, 8);
  });

  protected readonly quickActions = computed(() => {
    const actions: { label: string; icon: string; route: string }[] = [];
    if (this.permisos.can('cotizaciones')) {
      actions.push({ label: 'Nueva cotización', icon: '📝', route: '/dashboard/ventas/cotizaciones/nueva' });
    }
    if (this.permisos.can('facturas')) {
      actions.push({ label: 'Nueva factura', icon: '🧾', route: '/dashboard/ventas/facturas/nuevo' });
    }
    if (this.permisos.can('abonos')) {
      actions.push({ label: 'Nuevo abono', icon: '💵', route: '/dashboard/ventas/abonos/nuevo' });
    }
    if (this.permisos.can('cheques')) {
      actions.push({ label: 'Nuevo cheque', icon: '🏦', route: '/dashboard/ventas/cheques/nuevo' });
    }
    if (this.permisos.can('cxc')) {
      actions.push({ label: 'Ver CxC', icon: '💳', route: '/dashboard/ventas/cxc' });
    }
    if (this.permisos.can('guias-pendientes-facturar')) {
      actions.push({
        label: 'Guías por facturar',
        icon: '📦',
        route: '/dashboard/ventas/guias-pendientes-facturar',
      });
    }
    return actions;
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected puede(slug: string): boolean {
    return this.permisos.can(slug);
  }

  protected readonly mostrarGraficos = computed(
    () => this.permisos.can('facturas') || this.permisos.can('cxc'),
  );

  protected activityIcon(tipo: ActivityItem['tipo']): string {
    if (tipo === 'factura') return '🧾';
    if (tipo === 'abono') return '💵';
    return '📝';
  }

  protected formatFechaCorta(value: string): string {
    return formatFecha(value, 'corta');
  }

  private cargar(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    const hoy = this.todayKey;

    forkJoin({
      stats: this.permisos.can('facturas')
        ? this.facturasApi.estadisticas().pipe(catchError(() => of({ diaria: 0, mes: 0 })))
        : of({ diaria: 0, mes: 0 }),
      serie: this.permisos.can('facturas')
        ? this.facturasApi.serieMensual()
        : of([] as FacturaMesSerie[]),
      facturas: this.permisos.can('facturas')
        ? this.facturasApi.list({ limite: 8, pagina: 1 }).pipe(catchError(() => of({ items: [], total: 0 })))
        : of({ items: [] as FacturaListItem[], total: 0 }),
      cxc: this.permisos.can('cxc')
        ? this.cxcApi
            .list({ limite: 1, pagina: 1, estadoId: '1' })
            .pipe(catchError(() => of({ items: [], total: 0, saldos: 0, vencido: 0 })))
        : of({ items: [], total: 0, saldos: 0, vencido: 0 }),
      cxcVencidas: this.permisos.can('cxc')
        ? this.cxcApi
            .list({ limite: 5, pagina: 1, estadoId: '2' })
            .pipe(catchError(() => of({ items: [] as Cxc[], total: 0, saldos: 0, vencido: 0 })))
        : of({ items: [] as Cxc[], total: 0, saldos: 0, vencido: 0 }),
      guias: this.permisos.can('guias-pendientes-facturar')
        ? this.guiasApi
            .fetchPendientesFacturar({ page: 1, pageSize: 5 })
            .pipe(catchError(() => of({ items: [] as GuiaRemision[], total: 0, page: 1, pageSize: 5 })))
        : of({ items: [] as GuiaRemision[], total: 0, page: 1, pageSize: 5 }),
      cheques: this.permisos.can('cheques')
        ? this.chequesApi.avisos().pipe(
            catchError(() =>
              of({
                hoy,
                resumen: {
                  cartera: { cantidad: 0, valor: 0 },
                  vencidos: { cantidad: 0, valor: 0 },
                  hoy: { cantidad: 0, valor: 0 },
                  depositados: { cantidad: 0, valor: 0 },
                  proximos3: { cantidad: 0, valor: 0 },
                  proximos7: { cantidad: 0, valor: 0 },
                },
                vencidos: [] as Cheque[],
                paraHoy: [] as Cheque[],
                proximos: [] as Cheque[],
              }),
            ),
          )
        : of(null),
      abonos: this.permisos.can('abonos')
        ? this.abonosApi.list({ limite: 8, pagina: 1 }).pipe(catchError(() => of({ items: [] as Abono[], total: 0 })))
        : of({ items: [] as Abono[], total: 0 }),
      cotizaciones: this.permisos.can('cotizaciones')
        ? this.cotizacionesApi
            .list({ limite: 8, pagina: 1 })
            .pipe(catchError(() => of({ items: [] as CotizacionListItem[], total: 0 })))
        : of({ items: [] as CotizacionListItem[], total: 0 }),
    }).subscribe({
      next: (data) => {
        this.statsFactura.set(data.stats);
        this.serieMeses.set(data.serie);
        this.facturas.set(data.facturas.items.filter((item) => item.activa));
        this.facturasSri.set(data.facturas.items.filter((item) => item.activa && item.estado === 'pendiente').slice(0, 4));
        this.cxcSaldo.set(data.cxc.saldos);
        this.cxcVencido.set(data.cxc.vencido);
        this.cxcVencidas.set(data.cxcVencidas.items);
        this.guiasPendientes.set(data.guias.total);
        this.guias.set(data.guias.items);
        this.abonos.set(data.abonos.items);
        this.cotizaciones.set(data.cotizaciones.items.filter((item) => !item.anulado));
        if (data.cheques) {
          const avisos = [...data.cheques.vencidos, ...data.cheques.paraHoy];
          this.chequesAlerta.set(avisos.slice(0, 5));
          this.chequesAvisoCantidad.set(avisos.length);
          this.chequesAvisoValor.set(avisos.reduce((sum, item) => sum + item.valor, 0));
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('No se pudo cargar el resumen de ventas.');
      },
    });
  }

  private money(value: number): string {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(value || 0);
  }

  private etiquetaMes(anio: number, mes: number): string {
    return new Intl.DateTimeFormat('es-EC', { month: 'short' })
      .format(new Date(anio, mes - 1, 1))
      .replace('.', '');
  }

  private nombreMes(anio: number, mes: number): string {
    return new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(
      new Date(anio, mes - 1, 1),
    );
  }

  private moneyEje(value: number): string {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value || 0);
  }

  private escalaEje(valor: number): number {
    if (valor <= 0) return 1;
    const holgado = valor * 1.05;
    const exp = Math.pow(10, Math.floor(Math.log10(holgado)));
    const n = holgado / exp;
    const pasos = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const paso = pasos.find((item) => n <= item) ?? 10;
    return paso * exp;
  }

  private fechaMs(value: string): number {
    return parseFecha(value)?.getTime() ?? 0;
  }
}
