import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { emailDaCompra, tokenDaCompra } from '@/lib/compra'
import { emailParaMostrar } from '@/lib/compra-no-navegador'
import { faltaAConta } from '@/lib/emails/falta-a-conta'
import { semComentarios } from './sem-comentarios'

const ler = (f: string) => readFileSync(join(process.cwd(), f), 'utf-8')

const guardado = process.env.SESSION_SECRET
beforeEach(() => { process.env.SESSION_SECRET = 'segredo-de-teste' })
afterEach(() => {
  if (guardado === undefined) delete process.env.SESSION_SECRET
  else process.env.SESSION_SECRET = guardado
})

describe('o convite de quem pagou sem ter conta', () => {
  /**
   * O PIOR CASO DO FLUXO, e ele não tinha dono: o link do checkout da Kiwify é
   * uma URL, então ele circula. Quem comprava por fora caía num buraco — o
   * aviso ficava guardado sem dono, a Kiwify mandava o recibo (que não tem
   * link do curso), e o site não dizia NADA. Dinheiro entrando e silêncio
   * saindo, e a pessoa tendo que adivinhar que precisava criar uma conta com
   * exatamente o mesmo e-mail.
   */
  it('o token volta a dizer o e-mail da compra', () => {
    const t = tokenDaCompra('ana@exemplo.com')
    expect(emailDaCompra(t)).toBe('ana@exemplo.com')
  })

  it('token mexido não vale', () => {
    const t = tokenDaCompra('ana@exemplo.com')!
    const partes = t.split('.')
    const outro = Buffer.from('ladrao@exemplo.com', 'utf8').toString('base64url')
    expect(emailDaCompra(`${outro}.${partes[1]}.${partes[2]}`)).toBeNull()
  })

  it('token vencido não vale', () => {
    const t = tokenDaCompra('ana@exemplo.com', new Date('2026-01-01'))
    expect(emailDaCompra(t, new Date('2026-06-01'))).toBeNull()
  })

  it('sem SESSION_SECRET não existe convite, e nada quebra', () => {
    delete process.env.SESSION_SECRET
    expect(tokenDaCompra('ana@exemplo.com')).toBeNull()
    expect(emailDaCompra('qualquer.coisa.aqui')).toBeNull()
  })

  it('nada de token devolve nulo em vez de lançar', () => {
    expect(emailDaCompra(null)).toBeNull()
    expect(emailDaCompra('')).toBeNull()
    expect(emailDaCompra('uma-parte-só')).toBeNull()
    expect(emailParaMostrar(null)).toBeNull()
    expect(emailParaMostrar('')).toBeNull()
  })
})

describe('o lado do navegador não usa Buffer', () => {
  it('a tela lê o e-mail com atob, porque Buffer não existe no navegador', () => {
    // O erro apareceria só em produção, na tela de quem acabou de pagar.
    // `semComentarios` porque o comentário desse arquivo CITA "Buffer" para
    // dizer por que não o usa — terceira vez neste projeto que um teste que lê
    // prosa mede a prosa em vez do código.
    const fonte = semComentarios(ler('lib/compra-no-navegador.ts'))
    expect(fonte).not.toContain('Buffer')
    expect(fonte).toContain('atob')
    expect(emailParaMostrar(tokenDaCompra('ana@exemplo.com'))).toBe('ana@exemplo.com')
  })

  it('o módulo com o segredo é barrado em componente de cliente', () => {
    // `server-only` quebra o BUILD se a tela importar o arquivo errado.
    expect(ler('lib/compra.ts')).toContain("import 'server-only'")
    expect(ler('lib/compra-no-navegador.ts')).not.toContain("from 'crypto'")
  })
})

describe('a carta que avisa', () => {
  it('leva o convite no link', () => {
    const t = tokenDaCompra('ana@exemplo.com')!
    const carta = faltaAConta({ convite: t, plano: 'annual' })
    expect(carta.texto).toContain(`/cadastro?compra=${encodeURIComponent(t)}`)
    expect(carta.html).toContain('/cadastro?compra=')
  })

  it('sem convite, o link ainda leva ao cadastro', () => {
    // Sem SESSION_SECRET o token é nulo. A carta não pode virar um link roto.
    const carta = faltaAConta({ convite: null, plano: 'monthly' })
    expect(carta.texto).toContain('/cadastro')
    expect(carta.texto).not.toContain('compra=')
  })

  it('não é o recibo da Kiwify de novo', () => {
    // A Kiwify já manda valor e nota. A razão desta carta existir é o que o
    // recibo dela não tem: como entrar.
    const carta = faltaAConta({ convite: null, plano: 'annual' })
    expect(carta.texto).not.toMatch(/R\$|valor|nota fiscal/i)
  })
})

describe('quem o webhook avisa, e quantas vezes', () => {
  const rota = semComentarios(ler('app/api/webhook/kiwify/route.ts'))
  const bloco = rota.slice(rota.indexOf('if (!dono) {'), rota.indexOf('if (!dono) {') + 700)

  it('avisa só quando o aviso CONCEDE acesso', () => {
    // Reembolso sem dono não tem ninguém para avisar de nada.
    expect(bloco).toContain("regra.estado === 'active'")
  })

  it('avisa uma vez por e-mail, não a cada renovação', () => {
    /**
     * Uma assinatura sem dono renova todo mês. Repetir "falta criar a conta" a
     * cada cobrança ensinaria a pessoa a arquivar sem ler — e aí o e-mail que
     * importa, no dia em que importar, também não seria lido.
     */
    expect(bloco).toContain('paymentNotice.count')
    expect(bloco).toContain('anteriores === 0')
  })

  it('o envio vem DEPOIS de o aviso estar gravado', () => {
    // O dinheiro registrado vale mais que o e-mail. E `enviar` não lança, por
    // construção, então um provedor fora do ar não vira 500 nem reenvio.
    // Pelas CHAMADAS: `faltaAConta` aparece antes de tudo, na linha do import.
    expect(rota.indexOf('paymentNotice.create')).toBeLessThan(rota.indexOf('faltaAConta({'))
  })
})

describe('o cadastro confia no token, não no campo', () => {
  const rota = semComentarios(ler('app/api/student/signup/route.ts'))

  it('o e-mail do convite vence o e-mail digitado', () => {
    /**
     * Campo travado na tela é só desenho. Se o servidor usasse o que vem no
     * corpo, um caractere diferente faria o pagamento guardado deixar de
     * encontrar a conta que acabou de nascer para recebê-lo — o mesmo erro que
     * `linkDoCheckout` evita na ida.
     */
    expect(rota).toContain('emailDaCompra(')
    expect(rota).toContain('convidado\n      ? normaliseEmail(convidado)')
  })

  it('a tela manda o token junto', () => {
    const tela = ler('app/cadastro/page.tsx')
    expect(tela).toContain('compra: convite')
    expect(tela).toContain("searchParams.get('compra')")
  })

  it('o campo nasce preenchido e travado', () => {
    const tela = ler('app/cadastro/page.tsx')
    expect(tela).toContain('readOnly={Boolean(emailDaCompra)}')
  })
})

describe('a ida e a volta do checkout são o mesmo caminho', () => {
  it('o botão da Kiwify não abre aba nova', () => {
    /**
     * Com aba nova, a volta da Kiwify — o redirecionamento para /obrigado —
     * acontecia LÁ. Quem fecha a aba do pagamento por hábito, depois de ver
     * "compra aprovada" na tela da Kiwify, ficava com a aba antiga aberta na
     * tela de planos, dizendo "assine", depois de ter assinado.
     */
    const planos = semComentarios(ler('app/learn/[studentId]/assinar/view.tsx'))
    expect(planos).not.toContain('target="_blank"')
  })

  it('a volta confere sozinha, sem a pessoa tocar em nada', () => {
    // O aviso pode chegar depois da página abrir, e esperar com o dedo no
    // botão é o trabalho que menos cabe a quem acabou de pagar.
    const volta = semComentarios(ler('app/obrigado/view.tsx'))
    expect(volta).toContain('useEffect')
    expect(volta).toContain('esperas')
    expect(volta).toContain('clearTimeout')
  })

  it('a tentativa automática não acusa falha na tela', () => {
    // Avisar de um erro numa tentativa que a pessoa não pediu é assustá-la com
    // uma coisa que ela não fez.
    const volta = ler('app/obrigado/view.tsx')
    const efeito = volta.slice(volta.indexOf('useEffect(() => {'), volta.indexOf('async function conferir'))
    expect(efeito).not.toContain('setSemSorte')
  })
})
