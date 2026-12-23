export interface Banco {
  id: number;
  nombre: string;
  cuenta: string;
  estado: boolean;
}

export interface BancoFormData {
  nombre: string;
  cuenta: string;
  estado: boolean;
}

interface ApiBanco {
  id: number;
  nombre?: string;
  cuenta?: string;
  estado?: boolean | number | string;
}

export function mapBanco(banco: ApiBanco): Banco {
  return {
    id: banco.id,
    nombre: banco.nombre ?? '',
    cuenta: banco.cuenta ?? '',
    estado: banco.estado !== false && banco.estado !== 0 && banco.estado !== '0',
  };
}
