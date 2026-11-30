import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enviar, envioConfigurado, moldar, seguro } from '@/lib/email'
import { acessoLiberado } from '@/lib/emails/acesso-liberado'

/**
 * O e-mail não pode derrubar um pagamento.
 *
 * É a única coisa aqui que, falhando, custa dinheiro de verdade: o webhook
 * da Kiwify chama isto depois de gravar a compra, e um erro propagado viraria
 * um 500 — que faz a Kiwify reenviar o pedido por dez minutos batendo no
 * mesmo erro até desistir. Daí `enviar` não lançar nunca, por construção.
 */

const ORIGINAL = { ...process.env }
afterEach(() => {
  process.env = { ...ORIGINAL }
  vi.restoreAllMocks()
})

describe('enviar nunca lança', () => {
  it('não lança quando não há configuração nenhuma', async () => {
    delete process.env.RESEND_API_KEY
    delete process.env.EMAIL_REMETENTE
    await expect(enviar({ para: 'a@b.com', assunto: 'x', texto: 'x', html: 'x' })).resolves.toBe(false)
  })

  it('não lança quando a rede falha', async () => {
    process.env.RESEND_API_KEY = 'chave-de-teste'
    process.env.EMAIL_REMETENTE = 'LinguaKit <ola@send.exemplo.com>'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sem rede')))
    await expect(enviar({ para: 'a@b.com', assunto: 'x', texto: 'x', html: 'x' })).resolves.toBe(false)
  })

  it('não lança quando o provedor recusa', async () => {
    process.env.RESEND_API_KEY = 'chave-de-teste'
    process.env.EMAIL_REMETENTE = 'LinguaKit <ola@send.exemplo.com>'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 422 }))
    await expect(enviar({ para: 'a@b.com', assunto: 'x', texto: 'x', html: 'x' })).resolves.toBe(false)
  })

  it('devolve true quando o provedor aceita', async () => {
    process.env.RESEND_API_KEY = 'chave-de-teste'
    process.env.EMAIL_REMETENTE = 'LinguaKit <ola@send.exemplo.com>'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }))
    await expect(enviar({ para: 'a@b.com', assunto: 'x', texto: 'x', html: 'x' })).resolves.toBe(true)
  })

  it('não chama a rede sem configuração — nem para falhar', async () => {
    delete process.env.RESEND_API_KEY
    const falso = vi.fn()
    vi.stubGlobal('fetch', falso)
    await enviar({ para: 'a@b.com', assunto: 'x', texto: 'x', html: 'x' })
    expect(falso).not.toHaveBeenCalled()
  })
})

describe('sem configuração, o site é o que era', () => {
  it('envioConfigurado só é verdade com chave E remetente', () => {
    process.env.RESEND_API_KEY = 'k'
    delete process.env.EMAIL_REMETENTE
    expect(envioConfigurado()).toBe(false)

    process.env.EMAIL_REMETENTE = 'LinguaKit <ola@send.exemplo.com>'
    expect(envioConfigurado()).toBe(true)

    delete process.env.RESEND_API_KEY
    expect(envioConfigurado()).toBe(false)
  })
})

describe('o e-mail de acesso liberado', () => {
  const base = { nome: 'Marcos Dias', studentId: 'abc123', plano: 'annual' }

  it('leva o link do curso, que é a razão de ele existir', () => {
    // O recibo da Kiwify já diz que a pessoa pagou. O que ele não tem — e
    // não se adivinha — é /learn/<id>.
    const c = acessoLiberado({ ...base, renovaEm: new Date('2027-11-26') })
    expect(c.texto).toContain('/learn/abc123')
    expect(c.html).toContain('/learn/abc123')
  })

  it('chama a pessoa pelo primeiro nome', () => {
    const c = acessoLiberado({ ...base, renovaEm: null })
    expect(c.assunto).toContain('Marcos')
    expect(c.assunto).not.toContain('Dias')
  })

  it('aguenta nome vazio sem virar "undefined"', () => {
    for (const nome of ['', '   ', 'Ana']) {
      const c = acessoLiberado({ ...base, nome, renovaEm: null })
      expect(c.assunto).not.toMatch(/undefined|NaN/)
      expect(c.texto).not.toMatch(/undefined|NaN/)
    }
  })

  it('diz a data de renovação quando ela existe, e cala quando não', () => {
    const com = acessoLiberado({ ...base, renovaEm: new Date('2027-11-26') })
    expect(com.texto).toContain('26/11/2027')
    const sem = acessoLiberado({ ...base, renovaEm: null })
    expect(sem.texto).not.toMatch(/\d{2}\/\d{2}\/\d{4}/)
    // E em nenhum dos dois casos deixa de dizer como cancelar.
    expect(com.texto).toMatch(/cancelar/i)
    expect(sem.texto).toMatch(/cancelar/i)
  })

  it('tem versão em texto e em HTML', () => {
    const c = acessoLiberado({ ...base, renovaEm: null })
    expect(c.texto.length).toBeGreaterThan(80)
    expect(c.html).toContain('<html')
  })

  it('não promete que o recibo vem daqui', () => {
    // Quem manda recibo é a Kiwify. Prometer nota fiscal neste e-mail seria
    // uma promessa que o produto não cumpre.
    const c = acessoLiberado({ ...base, renovaEm: null })
    expect(c.texto.toLowerCase()).not.toMatch(/nota fiscal|recibo|comprovante/)
  })
})

describe('nada do banco entra cru no HTML', () => {
  it('escapa o nome', () => {
    const c = acessoLiberado({ nome: '<script>alert(1)</script>', studentId: 'x', plano: 'monthly', renovaEm: null })
    expect(c.html).not.toContain('<script>')
  })

  it('seguro() cobre os quatro caracteres', () => {
    expect(seguro('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;')
  })

  it('o molde não puxa imagem de lugar nenhum', () => {
    // E-mail cheio de imagem cai na aba de promoções, e imagem remota é
    // pixel de rastreio por acidente.
    expect(moldar('<p>oi</p>')).not.toMatch(/<img|background-image|url\(/)
  })
})

describe('os dois caminhos que liberam acesso mandam o e-mail', () => {
  const webhook = readFileSync(join(process.cwd(), 'app/api/webhook/kiwify/route.ts'), 'utf-8')
  const pagamento = readFileSync(join(process.cwd(), 'lib/pagamento.ts'), 'utf-8')

  it('o webhook manda', () => {
    expect(webhook).toContain('acessoLiberado')
  })

  it('"já paguei e não liberou" também manda', () => {
    // O outro caminho. Esquecê-lo deixaria sem e-mail justamente quem já
    // passou por um susto com o pagamento.
    expect(pagamento).toContain('acessoLiberado')
  })

  it('o webhook só manda quando o acesso é NOVO', () => {
    // A Kiwify renova sozinha todo mês. Mandar "está liberado" a cada
    // renovação treina a pessoa a arquivar sem ler.
    expect(webhook).toMatch(/dono\.plan \?\? 'free'\) === 'free'/)
  })

  it('o envio vem DEPOIS de gravar o pagamento', () => {
    // A CHAMADA, não o identificador: a primeira ocorrência de
    // "acessoLiberado" é a linha de import, lá no topo, e medir por ela
    // dizia que o envio vinha antes de tudo. Já caí nessa neste projeto.
    const gravou = webhook.indexOf('appliedAt: new Date()')
    const mandou = webhook.indexOf('acessoLiberado({')
    expect(gravou, 'não achei a gravação').toBeGreaterThan(-1)
    expect(mandou, 'não achei a chamada').toBeGreaterThan(-1)
    expect(mandou).toBeGreaterThan(gravou)
  })
})
