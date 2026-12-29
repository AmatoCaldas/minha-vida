import { hoje } from '../regras/datas'
import type { Campo } from './tipos'

type Extra = Partial<Campo>
const campo = (tipo: Campo['tipo']) => (id: string, rotulo: string, extra: Extra = {}): Campo => ({ id, rotulo, tipo, ...extra })

export const texto = campo('texto')
export const longo = campo('longo')
export const numero = (id: string, rotulo: string, extra: Extra = {}): Campo => ({ id, rotulo, tipo: 'numero', min: 0, ...extra })
export const valor = (id: string, rotulo: string, extra: Extra = {}): Campo => ({ id, rotulo, tipo: 'dinheiro', min: 0, ...extra })
export const data = campo('data')
export const hora = campo('hora')
export const sim = campo('sim')
export const nota = campo('nota')
export const imagem = campo('imagem')
export const arquivos = campo('arquivos')
export const link = campo('link')
export const lista = campo('lista')
export const opcao = (id: string, rotulo: string, opcoes: readonly string[], extra: Extra = {}): Campo => ({ id, rotulo, tipo: 'opcao', opcoes, ...extra })
export const ref = (id: string, rotulo: string, colecao: string, extra: Extra = {}): Campo => ({ id, rotulo, tipo: 'ref', ref: colecao, ...extra })
export const refs = (id: string, rotulo: string, colecao: string, extra: Extra = {}): Campo => ({ id, rotulo, tipo: 'refs', ref: colecao, ...extra })
export const itens = (id: string, rotulo: string, subcampos: readonly Campo[], extra: Extra = {}): Campo => ({ id, rotulo, tipo: 'itens', subcampos, ...extra })

export const obrigatorio: Extra = { obrigatorio: true }
export const diaDeHoje: Extra = { obrigatorio: true, padrao: hoje }
export const obs = longo('obs', 'Observações')
export const personalizavel: Extra = { aberta: true }
export const PRIORIDADES = ['Alta', 'Média', 'Baixa'] as const
