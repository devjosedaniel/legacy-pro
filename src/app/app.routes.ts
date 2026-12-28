import { Routes } from '@angular/router';
import { authGuard, guestGuard, permisoGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
    canActivate: [guestGuard],
  },
  {
    path: 'aprobacion',
    children: [
      {
        path: '**',
        loadComponent: () =>
          import('./features/aprobacion/aprobacion-public.component').then(
            (m) => m.AprobacionPublicComponent,
          ),
      },
    ],
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'inventario', pathMatch: 'full' },
      {
        path: 'inventario',
        loadComponent: () =>
          import('./features/dashboard/home/dashboard-home.component').then(
            (m) => m.DashboardHomeComponent,
          ),
        canActivate: [permisoGuard('inventario')],
      },
      {
        path: 'productos',
        loadComponent: () =>
          import('./features/productos/productos-list/productos-list.component').then(
            (m) => m.ProductosListComponent,
          ),
        canActivate: [permisoGuard('productos')],
      },
      {
        path: 'productos/nuevo',
        loadComponent: () =>
          import('./features/productos/producto-form/producto-form.component').then(
            (m) => m.ProductoFormComponent,
          ),
        canActivate: [permisoGuard('productos')],
      },
      {
        path: 'productos/:id',
        loadComponent: () =>
          import('./features/productos/producto-detail/producto-detail.component').then(
            (m) => m.ProductoDetailComponent,
          ),
        canActivate: [permisoGuard('productos')],
      },
      {
        path: 'productos/:id/editar',
        loadComponent: () =>
          import('./features/productos/producto-form/producto-form.component').then(
            (m) => m.ProductoFormComponent,
          ),
        canActivate: [permisoGuard('productos')],
      },
      {
        path: 'movimientos',
        loadComponent: () =>
          import('./features/movimientos/movimientos-list/movimientos-list.component').then(
            (m) => m.MovimientosListComponent,
          ),
        canActivate: [permisoGuard('movimientos')],
      },
      {
        path: 'movimientos/nuevo',
        loadComponent: () =>
          import('./features/movimientos/movement-form/movement-form.component').then(
            (m) => m.MovementFormComponent,
          ),
        canActivate: [permisoGuard('movimientos')],
      },
      {
        path: 'retazos',
        loadComponent: () =>
          import('./features/retazos/retazos-list/retazos-list.component').then(
            (m) => m.RetazosListComponent,
          ),
        canActivate: [permisoGuard('retazos')],
      },
      {
        path: 'reportes',
        loadComponent: () =>
          import('./features/reportes/reportes-home/reportes-home.component').then(
            (m) => m.ReportesHomeComponent,
          ),
        canActivate: [permisoGuard('reportes-inventario')],
      },
      {
        path: 'reportes/retazos-disponibles',
        loadComponent: () =>
          import('./features/reportes/retazos-disponibles-report/retazos-disponibles-report.component').then(
            (m) => m.RetazosDisponiblesReportComponent,
          ),
        canActivate: [permisoGuard('reportes-inventario')],
      },
      {
        path: 'usuarios',
        loadComponent: () =>
          import('./features/usuarios/usuarios-list/usuarios-list.component').then(
            (m) => m.UsuariosListComponent,
          ),
        canActivate: [permisoGuard('usuarios')],
      },
      {
        path: 'usuarios/nuevo',
        loadComponent: () =>
          import('./features/usuarios/usuario-form/usuario-form.component').then(
            (m) => m.UsuarioFormComponent,
          ),
        canActivate: [permisoGuard('usuarios')],
      },
      {
        path: 'usuarios/:id/editar',
        loadComponent: () =>
          import('./features/usuarios/usuario-form/usuario-form.component').then(
            (m) => m.UsuarioFormComponent,
          ),
        canActivate: [permisoGuard('usuarios')],
      },
      {
        path: 'perfiles',
        loadComponent: () =>
          import('./features/perfiles/perfiles-list/perfiles-list.component').then(
            (m) => m.PerfilesListComponent,
          ),
        canActivate: [permisoGuard('perfiles')],
      },
      {
        path: 'perfiles/nuevo',
        loadComponent: () =>
          import('./features/perfiles/perfil-form/perfil-form.component').then(
            (m) => m.PerfilFormComponent,
          ),
        canActivate: [permisoGuard('perfiles')],
      },
      {
        path: 'perfiles/:id/editar',
        loadComponent: () =>
          import('./features/perfiles/perfil-form/perfil-form.component').then(
            (m) => m.PerfilFormComponent,
          ),
        canActivate: [permisoGuard('perfiles')],
      },
      { path: 'produccion', redirectTo: 'produccion/ordenes', pathMatch: 'full' },
      {
        path: 'produccion/ordenes',
        loadComponent: () =>
          import('./features/produccion/ordenes/ordenes-list.component').then(
            (m) => m.OrdenesListComponent,
          ),
        canActivate: [permisoGuard('produccion-ordenes')],
      },
      {
        path: 'produccion/ordenes/:id',
        loadComponent: () =>
          import('./features/produccion/orden-produccion-detail/orden-produccion-detail.component').then(
            (m) => m.OrdenProduccionDetailComponent,
          ),
        canActivate: [permisoGuard('produccion-ordenes')],
      },
      {
        path: 'produccion/planificacion',
        loadComponent: () =>
          import('./features/produccion/planificacion/planificacion-list.component').then(
            (m) => m.PlanificacionListComponent,
          ),
        canActivate: [permisoGuard('produccion-planificacion')],
      },
      {
        path: 'produccion/planificacion/:id',
        loadComponent: () =>
          import('./features/produccion/orden-produccion-detail/orden-produccion-detail.component').then(
            (m) => m.OrdenProduccionDetailComponent,
          ),
        canActivate: [permisoGuard('produccion-planificacion')],
      },
      {
        path: 'produccion/reportes',
        loadComponent: () =>
          import('./features/produccion/produccion-reportes/produccion-reportes.component').then(
            (m) => m.ProduccionReportesComponent,
          ),
        canActivate: [permisoGuard('produccion-reportes')],
      },
      {
        path: 'produccion/grupos',
        loadComponent: () =>
          import('./features/produccion/grupos/grupos-list/grupos-list.component').then(
            (m) => m.GruposListComponent,
          ),
        canActivate: [permisoGuard('produccion-grupos')],
      },
      {
        path: 'produccion/grupos/:id',
        loadComponent: () =>
          import('./features/produccion/grupos/grupo-detail/grupo-detail.component').then(
            (m) => m.GrupoDetailComponent,
          ),
        canActivate: [permisoGuard('produccion-grupos')],
      },
      {
        path: 'produccion/guias-remision',
        loadComponent: () =>
          import('./features/produccion/guias-remision/guias-remision-list.component').then(
            (m) => m.GuiasRemisionListComponent,
          ),
        canActivate: [permisoGuard('produccion-guias-remision')],
      },
      { path: 'ventas', redirectTo: 'ventas/resumen', pathMatch: 'full' },
      {
        path: 'ventas/resumen',
        loadComponent: () =>
          import('./features/ventas/resumen/ventas-resumen.component').then((m) => m.VentasResumenComponent),
        canActivate: [permisoGuard('ventas-resumen')],
      },
      {
        path: 'ventas/clientes',
        loadComponent: () =>
          import('./features/ventas/clientes/clientes-list.component').then((m) => m.ClientesListComponent),
        canActivate: [permisoGuard('clientes')],
      },
      {
        path: 'ventas/clientes/nuevo',
        loadComponent: () =>
          import('./features/ventas/clientes/cliente-form.component').then((m) => m.ClienteFormComponent),
        canActivate: [permisoGuard('clientes')],
      },
      {
        path: 'ventas/clientes/:id',
        loadComponent: () =>
          import('./features/ventas/clientes/cliente-form.component').then((m) => m.ClienteFormComponent),
        canActivate: [permisoGuard('clientes')],
      },
      {
        path: 'ventas/cotizaciones',
        loadComponent: () =>
          import('./features/ventas/cotizaciones/cotizaciones-list.component').then(
            (m) => m.CotizacionesListComponent,
          ),
        canActivate: [permisoGuard('cotizaciones')],
      },
      {
        path: 'ventas/cotizaciones/nueva',
        loadComponent: () =>
          import('./features/ventas/cotizaciones/cotizacion-form.component').then(
            (m) => m.CotizacionFormComponent,
          ),
        canActivate: [permisoGuard('cotizaciones')],
      },
      {
        path: 'ventas/cotizaciones/:id',
        loadComponent: () =>
          import('./features/ventas/cotizaciones/cotizacion-detail.component').then(
            (m) => m.CotizacionDetailComponent,
          ),
        canActivate: [permisoGuard('cotizaciones')],
      },
      {
        path: 'ventas/facturas',
        loadComponent: () =>
          import('./features/ventas/facturas/facturas-list.component').then((m) => m.FacturasListComponent),
        canActivate: [permisoGuard('facturas')],
      },
      {
        path: 'ventas/facturas/nuevo',
        loadComponent: () =>
          import('./features/ventas/facturas/factura-form.component').then((m) => m.FacturaFormComponent),
        canActivate: [permisoGuard('facturas')],
      },
      {
        path: 'ventas/facturas/:id/editar',
        loadComponent: () =>
          import('./features/ventas/facturas/factura-form.component').then((m) => m.FacturaFormComponent),
        canActivate: [permisoGuard('facturas')],
      },
      {
        path: 'ventas/facturas/:id',
        loadComponent: () =>
          import('./features/ventas/facturas/factura-detail.component').then((m) => m.FacturaDetailComponent),
        canActivate: [permisoGuard('facturas')],
      },
      {
        path: 'ventas/cxc',
        loadComponent: () =>
          import('./features/ventas/cxc/cxc-list.component').then((m) => m.CxcListComponent),
        canActivate: [permisoGuard('cxc')],
      },
      {
        path: 'ventas/cxc/:id',
        loadComponent: () =>
          import('./features/ventas/cxc/cxc-detail.component').then((m) => m.CxcDetailComponent),
        canActivate: [permisoGuard('cxc')],
      },
      {
        path: 'ventas/abonos',
        loadComponent: () =>
          import('./features/ventas/abonos/abonos-list.component').then((m) => m.AbonosListComponent),
        canActivate: [permisoGuard('abonos')],
      },
      {
        path: 'ventas/abonos/nuevo',
        loadComponent: () =>
          import('./features/ventas/abonos/abono-form.component').then((m) => m.AbonoFormComponent),
        canActivate: [permisoGuard('abonos')],
      },
      {
        path: 'ventas/abonos/:id',
        loadComponent: () =>
          import('./features/ventas/abonos/abono-detail.component').then((m) => m.AbonoDetailComponent),
        canActivate: [permisoGuard('abonos')],
      },
      {
        path: 'ventas/control-facturas',
        loadComponent: () =>
          import('./features/ventas/control-facturas/control-facturas.component').then(
            (m) => m.ControlFacturasComponent,
          ),
        canActivate: [permisoGuard('control-facturas')],
      },
      {
        path: 'ventas/guias-pendientes-facturar',
        loadComponent: () =>
          import('./features/ventas/guias-pendientes-facturar/guias-pendientes-facturar-list.component').then(
            (m) => m.GuiasPendientesFacturarListComponent,
          ),
        canActivate: [permisoGuard('guias-pendientes-facturar')],
      },
      {
        path: 'ventas/notas-credito',
        loadComponent: () =>
          import('./features/ventas/notas-credito/notas-credito-list.component').then(
            (m) => m.NotasCreditoListComponent,
          ),
        canActivate: [permisoGuard('notas-credito')],
      },
      {
        path: 'ventas/notas-credito/nueva',
        loadComponent: () =>
          import('./features/ventas/notas-credito/nota-credito-form.component').then(
            (m) => m.NotaCreditoFormComponent,
          ),
        canActivate: [permisoGuard('notas-credito')],
      },
      {
        path: 'ventas/notas-credito/:id',
        loadComponent: () =>
          import('./features/ventas/notas-credito/nota-credito-detail.component').then(
            (m) => m.NotaCreditoDetailComponent,
          ),
        canActivate: [permisoGuard('notas-credito')],
      },
      {
        path: 'ventas/cheques',
        loadComponent: () =>
          import('./features/ventas/cheques/cheques-list.component').then((m) => m.ChequesListComponent),
        canActivate: [permisoGuard('cheques')],
      },
      {
        path: 'ventas/cheques/nuevo',
        loadComponent: () =>
          import('./features/ventas/cheques/cheque-form.component').then((m) => m.ChequeFormComponent),
        canActivate: [permisoGuard('cheques')],
      },
      {
        path: 'ventas/cheques/:id/editar',
        loadComponent: () =>
          import('./features/ventas/cheques/cheque-form.component').then((m) => m.ChequeFormComponent),
        canActivate: [permisoGuard('cheques')],
      },
      {
        path: 'ventas/cheques/:id',
        loadComponent: () =>
          import('./features/ventas/cheques/cheque-detail.component').then((m) => m.ChequeDetailComponent),
        canActivate: [permisoGuard('cheques')],
      },
      {
        path: 'produccion/guias-remision/:id',
        loadComponent: () =>
          import('./features/produccion/guias-remision/guia-remision-detail.component').then(
            (m) => m.GuiaRemisionDetailComponent,
          ),
        canActivate: [permisoGuard('produccion-guias-remision')],
      },
      { path: 'compras', redirectTo: 'compras/ordenes', pathMatch: 'full' },
      {
        path: 'compras/ordenes',
        loadComponent: () =>
          import('./features/compras/ordenes/ordenes-compra-list.component').then(
            (m) => m.OrdenesCompraListComponent,
          ),
        canActivate: [permisoGuard('compras-ordenes')],
      },
      {
        path: 'compras/ordenes/nueva',
        loadComponent: () =>
          import('./features/compras/ordenes/orden-compra-form.component').then(
            (m) => m.OrdenCompraFormComponent,
          ),
        canActivate: [permisoGuard('compras-ordenes')],
      },
      {
        path: 'compras/ordenes/:id/editar',
        loadComponent: () =>
          import('./features/compras/ordenes/orden-compra-form.component').then(
            (m) => m.OrdenCompraFormComponent,
          ),
        canActivate: [permisoGuard('compras-ordenes')],
      },
      {
        path: 'compras/ordenes/:id',
        loadComponent: () =>
          import('./features/compras/ordenes/orden-compra-detail.component').then(
            (m) => m.OrdenCompraDetailComponent,
          ),
        canActivate: [permisoGuard('compras-ordenes')],
      },
      {
        path: 'compras/proveedores',
        loadComponent: () =>
          import('./features/compras/proveedores/proveedores-list.component').then(
            (m) => m.ProveedoresListComponent,
          ),
        canActivate: [permisoGuard('compras-proveedores')],
      },
      {
        path: 'compras/proveedores/categorias',
        loadComponent: () =>
          import('./features/compras/categorias/categorias-list.component').then(
            (m) => m.CategoriasListComponent,
          ),
        canActivate: [permisoGuard('compras-proveedores')],
      },
      {
        path: 'compras/proveedores/nuevo',
        loadComponent: () =>
          import('./features/compras/proveedores/proveedor-form.component').then(
            (m) => m.ProveedorFormComponent,
          ),
        canActivate: [permisoGuard('compras-proveedores')],
      },
      {
        path: 'compras/proveedores/:id',
        loadComponent: () =>
          import('./features/compras/proveedores/proveedor-form.component').then(
            (m) => m.ProveedorFormComponent,
          ),
        canActivate: [permisoGuard('compras-proveedores')],
      },
      {
        path: 'compras/tipos',
        loadComponent: () =>
          import('./features/compras/tipos/transferencia-tipos.component').then(
            (m) => m.TransferenciaTiposComponent,
          ),
        canActivate: [permisoGuard('compras-transferencias')],
      },
      {
        path: 'compras/transferencias',
        loadComponent: () =>
          import('./features/compras/transferencias/transferencias-list.component').then(
            (m) => m.TransferenciasListComponent,
          ),
        canActivate: [permisoGuard('compras-transferencias')],
      },
      {
        path: 'compras/transferencias/nueva',
        loadComponent: () =>
          import('./features/compras/transferencias/transferencia-form.component').then(
            (m) => m.TransferenciaFormComponent,
          ),
        canActivate: [permisoGuard('compras-transferencias')],
      },
      {
        path: 'compras/transferencias/:id',
        loadComponent: () =>
          import('./features/compras/transferencias/transferencia-detail.component').then(
            (m) => m.TransferenciaDetailComponent,
          ),
        canActivate: [permisoGuard('compras-transferencias')],
      },
      {
        path: 'compras/importaciones',
        loadComponent: () =>
          import('./features/compras/importaciones/importaciones-list.component').then(
            (m) => m.ImportacionesListComponent,
          ),
        canActivate: [permisoGuard('compras-importaciones')],
      },
      {
        path: 'compras/importaciones/nueva',
        loadComponent: () =>
          import('./features/compras/importaciones/importacion-form.component').then(
            (m) => m.ImportacionFormComponent,
          ),
        canActivate: [permisoGuard('compras-importaciones')],
      },
      {
        path: 'compras/facturas',
        loadComponent: () =>
          import('./features/compras/facturas/facturas-compra-list.component').then(
            (m) => m.FacturasCompraListComponent,
          ),
        canActivate: [permisoGuard('compras-facturas')],
      },
      {
        path: 'compras/facturas/nueva',
        loadComponent: () =>
          import('./features/compras/facturas/factura-compra-form.component').then(
            (m) => m.FacturaCompraFormComponent,
          ),
        canActivate: [permisoGuard('compras-facturas')],
      },
      {
        path: 'compras/facturas/:id',
        loadComponent: () =>
          import('./features/compras/facturas/factura-compra-detail.component').then(
            (m) => m.FacturaCompraDetailComponent,
          ),
        canActivate: [permisoGuard('compras-facturas')],
      },
      {
        path: 'compras/cxp',
        loadComponent: () =>
          import('./features/compras/cxp/cxp-list.component').then((m) => m.CxpListComponent),
        canActivate: [permisoGuard('compras-cxp')],
      },
      {
        path: 'compras/cxp/:id',
        loadComponent: () =>
          import('./features/compras/cxp/cxp-detail.component').then((m) => m.CxpDetailComponent),
        canActivate: [permisoGuard('compras-cxp')],
      },
      {
        path: 'compras/importaciones/:id',
        loadComponent: () =>
          import('./features/compras/importaciones/importacion-form.component').then(
            (m) => m.ImportacionFormComponent,
          ),
        canActivate: [permisoGuard('compras-importaciones')],
      },
      { path: 'contabilidad', redirectTo: 'contabilidad/recibidos', pathMatch: 'full' },
      {
        path: 'contabilidad/bancos',
        loadComponent: () =>
          import('./features/contabilidad/bancos/bancos-list.component').then(
            (m) => m.BancosListComponent,
          ),
        canActivate: [permisoGuard('bancos')],
      },
      {
        path: 'contabilidad/bancos/nuevo',
        loadComponent: () =>
          import('./features/contabilidad/bancos/banco-form.component').then(
            (m) => m.BancoFormComponent,
          ),
        canActivate: [permisoGuard('bancos')],
      },
      {
        path: 'contabilidad/bancos/:id',
        loadComponent: () =>
          import('./features/contabilidad/bancos/banco-form.component').then(
            (m) => m.BancoFormComponent,
          ),
        canActivate: [permisoGuard('bancos')],
      },
      {
        path: 'contabilidad/emision',
        loadComponent: () =>
          import('./features/contabilidad/emision/sri-emision-config.component').then(
            (m) => m.SriEmisionConfigComponent,
          ),
        canActivate: [permisoGuard('sri-emision-config')],
      },
      {
        path: 'contabilidad/recibidos',
        loadComponent: () =>
          import('./features/contabilidad/recibidos/sri-recibidos-list.component').then(
            (m) => m.SriRecibidosListComponent,
          ),
        canActivate: [permisoGuard('sri-recibidos')],
      },
      {
        path: 'contabilidad/recibidos/importar',
        loadComponent: () =>
          import('./features/contabilidad/recibidos/sri-recibido-import.component').then(
            (m) => m.SriRecibidoImportComponent,
          ),
        canActivate: [permisoGuard('sri-recibidos')],
      },
      {
        path: 'contabilidad/recibidos/:id',
        loadComponent: () =>
          import('./features/contabilidad/recibidos/sri-recibido-detail.component').then(
            (m) => m.SriRecibidoDetailComponent,
          ),
        canActivate: [permisoGuard('sri-recibidos')],
      },
    ],
  },
  { path: '', redirectTo: 'dashboard/inventario', pathMatch: 'full' },
  { path: '**', redirectTo: 'dashboard/inventario' },
];
