export const PAISES_CLIENTE = ['Ecuador', 'Colombia'] as const;

export const CIUDADES_POR_PAIS: Record<string, string[]> = {
  Ecuador: [
    'Cuenca',
    'Duran',
    'El Carmen',
    'Guayaquil',
    'Latacunga',
    'Machala',
    'Manta',
    'Quito',
    'Riobamba',
  ],
  Colombia: ['Barranquilla', 'Cali', 'Popayán', 'Villarica', 'Yumbo'],
};

export const EMPRESAS_CLIENTE = [
  { id: 1, nombre: 'Serflex' },
  { id: 2, nombre: 'ServiGraphic' },
] as const;

export function empresaNombre(id?: number | null): string {
  if (!id) return '—';
  return EMPRESAS_CLIENTE.find((empresa) => empresa.id === id)?.nombre ?? String(id);
}
