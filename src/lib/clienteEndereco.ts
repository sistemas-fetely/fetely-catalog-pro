import type { Cliente } from "@/types/cliente";
import { digits, type CepData } from "./documento";

export function cepProntoParaBusca(cep: string): boolean {
  return digits(cep).length === 8;
}

export function aplicarCepPrincipal(cliente: Cliente, endereco: CepData): Cliente {
  return {
    ...cliente,
    cep: endereco.cep,
    logradouro: endereco.logradouro || cliente.logradouro,
    bairro: endereco.bairro || cliente.bairro,
    cidade: endereco.cidade || cliente.cidade,
    estado: endereco.uf || cliente.estado,
  };
}

export function aplicarCepEntrega(cliente: Cliente, endereco: CepData): Cliente {
  return {
    ...cliente,
    entregaCep: endereco.cep,
    entregaLogradouro: endereco.logradouro || cliente.entregaLogradouro,
    entregaBairro: endereco.bairro || cliente.entregaBairro,
    entregaCidade: endereco.cidade || cliente.entregaCidade,
    entregaEstado: endereco.uf || cliente.entregaEstado,
  };
}
