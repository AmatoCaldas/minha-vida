import type { Evento } from './agenda'
import { somarDias } from './datas'

const escapar = (t: string) => t.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n')
const compacta = (dia: string, hora?: string) => dia.replaceAll('-', '') + (hora ? `T${hora.replace(':', '')}00` : '')

/** Linhas de .ics têm no máximo 75 bytes; a continuação começa com espaço. */
function dobrar(linha: string): string {
  const partes: string[] = []
  let atual = ''
  let bytes = 0
  for (const c of linha) {
    const n = new TextEncoder().encode(c).length
    if (bytes + n > 73) {
      partes.push(atual)
      atual = ''
      bytes = 0
    }
    atual += c
    bytes += n
  }
  return [...partes, atual].join('\r\n ')
}

/** Evento com hora avisa `min` antes. O de dia inteiro avisa às 9h, tantos dias antes quantos couberem em `min`. */
function gatilho(min: number, diaInteiro: boolean): string {
  const depoisDoInicio = diaInteiro ? 540 - Math.floor(min / 1440) * 1440 : -min
  return `${depoisDoInicio < 0 ? '-' : ''}PT${Math.abs(depoisDoInicio)}M`
}

/**
 * Arquivo para o Calendário do iPhone, que é quem dá o alerta: um app sem
 * servidor não consegue disparar notificação com a tela fechada.
 */
export function gerarIcs(eventos: readonly Evento[], antecedencia: (e: Evento) => number | null, agora = new Date()): string {
  const carimbo = `${agora.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`
  const linhas = eventos.flatMap((e) => {
    const min = antecedencia(e)
    const quando = e.inicio
      ? [`DTSTART:${compacta(e.data, e.inicio)}`, ...(e.fim ? [`DTEND:${compacta(e.data, e.fim)}`] : ['DURATION:PT1H'])]
      : [`DTSTART;VALUE=DATE:${compacta(e.data)}`, `DTEND;VALUE=DATE:${compacta(somarDias(e.data, 1))}`]
    return [
      'BEGIN:VEVENT',
      `UID:${e.registroId}-${compacta(e.data)}@minha-vida`,
      `DTSTAMP:${carimbo}`,
      ...quando,
      `SUMMARY:${escapar(e.titulo)}`,
      `CATEGORIES:${escapar(e.origem)}`,
      ...(e.local ? [`LOCATION:${escapar(e.local)}`] : []),
      ...(min === null ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapar(e.titulo)}`, `TRIGGER:${gatilho(min, !e.inicio)}`, 'END:VALARM']),
      'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Minha Vida//PT-BR', 'CALSCALE:GREGORIAN', ...linhas, 'END:VCALENDAR'].map(dobrar).join('\r\n') + '\r\n'
}
