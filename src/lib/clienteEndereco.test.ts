// @ts-expect-error — bun:test é fornecido pelo runner do Bun.
import { expect, test } from "bun:test";
import type { Cliente } from "@/types/cliente";
import type { CepData } from "./documento";
import { aplicarCepEntrega, aplicarCepPrincipal, cepProntoParaBusca } from "./clienteEndereco";

const cliente = {
  cep: "",
  logradouro: "",
  numero: "125",
  complemento: "Sala 4",
  bairro: "",
  cidade: "",
  estado: "",
  entregaCep: "",
  entregaLogradouro: "",
  entregaNumero: "80",
  entregaComplemento: "Depósito",
  entregaBairro: "",
  entregaCidade: "",
  entregaEstado: "",
} as Cliente;

const endereco: CepData = {
  cep: "01001-000",
  logradouro: "Praça da Sé",
  bairro: "Sé",
  cidade: "São Paulo",
  uf: "SP",
};

test("CEP dispara a busca somente com oito dígitos", () => {
  expect(cepProntoParaBusca("01001-00")).toBe(false);
  expect(cepProntoParaBusca("01001-000")).toBe(true);
});

test("endereço principal é preenchido sem apagar número e complemento", () => {
  const resultado = aplicarCepPrincipal(cliente, endereco);
  expect(resultado).toMatchObject({
    cep: "01001-000",
    logradouro: "Praça da Sé",
    numero: "125",
    complemento: "Sala 4",
    bairro: "Sé",
    cidade: "São Paulo",
    estado: "SP",
  });
});

test("endereço de entrega é preenchido sem apagar número e complemento", () => {
  const resultado = aplicarCepEntrega(cliente, endereco);
  expect(resultado).toMatchObject({
    entregaCep: "01001-000",
    entregaLogradouro: "Praça da Sé",
    entregaNumero: "80",
    entregaComplemento: "Depósito",
    entregaBairro: "Sé",
    entregaCidade: "São Paulo",
    entregaEstado: "SP",
  });
});

test("campos não retornados pelo ViaCEP preservam o que já foi digitado", () => {
  const atual = { ...cliente, logradouro: "Endereço informado manualmente" };
  const resultado = aplicarCepPrincipal(atual, { ...endereco, logradouro: "" });
  expect(resultado.logradouro).toBe("Endereço informado manualmente");
});
