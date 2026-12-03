import type { Metadata } from 'next'
import { BotaoDeCookies } from '@/components/BotaoDeCookies'
import { Contato, PaginaLegal } from '@/components/PaginaLegal'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: `Política de Privacidade — ${LEGAL.produto}`,
  description: 'O que o LinguaKit guarda sobre você, por quê, com quem divide e como apagar.',
  alternates: { canonical: '/privacidade' },
}

/**
 * A política de privacidade.
 *
 * Cada afirmação aqui foi conferida no código antes de ser escrita. "A
 * gravação não sai do aparelho" só está escrito porque o componente de
 * gravação guarda o áudio num blob do navegador e não envia para lugar
 * nenhum. Política de privacidade que descreve um site imaginário é pior do
 * que não ter, porque vira promessa quebrada.
 *
 * ATÉ 29/11/2026 esta página dizia, em negrito, que não havia rastreador
 * nenhum no site — e era verdade. Deixou de ser quando o pixel do Meta
 * entrou, para medir quais anúncios trazem alunos. O texto foi reescrito no
 * mesmo dia, e não depois: uma política que descreve a versão anterior do
 * site é exatamente o tipo de promessa quebrada que o parágrafo acima
 * existe para evitar.
 *
 * O pixel só carrega depois do "sim" no banner — ver components/PixelDoMeta.
 * Quem recusa não baixa script nenhum do facebook.net, e é por isso que
 * esta página pode dizer "se você recusou, nada é enviado" sem ressalva.
 */
export default function PrivacidadePage() {
  return (
    <PaginaLegal
      titulo="Política de Privacidade"
      resumo="O que guardamos sobre você, por quê, com quem dividimos e como apagar tudo."
    >
      <h2>O resumo, em quatro linhas</h2>
      <p>
        O {LEGAL.produto} guarda o que precisa para o curso funcionar: o seu
        nome, o seu e-mail, a sua senha em forma embaralhada e o que você
        estudou. Existe <strong>um</strong> rastreador, o pixel do Facebook, e
        ele <strong>só carrega se você aceitar</strong> no aviso que aparece na
        primeira visita — serve para sabermos quais anúncios trazem alunos. Não
        há Google Analytics nem gerenciador de tags. A sua voz, quando você
        grava para comparar a pronúncia, <strong>não sai do seu aparelho</strong>.
        E você pode pedir para apagar tudo.
      </p>

      <h2>Quem é o responsável</h2>
      <p>
        O site é mantido por <strong>{LEGAL.responsavel}</strong>, pessoa
        física, de {LEGAL.localidade}. Ele é o <strong>controlador</strong> dos
        seus dados, na definição da LGPD: é quem decide o que é guardado e
        para quê.
      </p>
      <p>
        Ele é também o <strong>encarregado pelo tratamento de dados pessoais</strong>{' '}
        (o <em>DPO</em> do art. 41 da LGPD) — o canal para o qual você escreve
        quando quiser exercer um direito, reclamar de alguma coisa, ou quando
        a ANPD precisar falar com alguém. A operação é de uma pessoa só, e
        apontar outro nome para esse papel seria inventar um departamento que
        não existe. Para falar com ele, <Contato />.
      </p>

      <h2>O que a gente guarda, e por quê</h2>
      <p>
        <strong>Quando você cria uma conta:</strong> o nome que você escolheu
        ser chamado, o seu e-mail e a sua senha. A senha nunca é guardada como
        você a digitou — fica como um <em>hash</em> scrypt, que é um
        embaralhamento de mão única. Nem nós conseguimos ler a sua senha.
      </p>
      <p>
        <strong>Quando você estuda:</strong> as unidades que você concluiu, as
        respostas que você marcou nos exercícios, os erros que entraram na sua
        revisão e o resultado do teste de nível. É disso que o portal monta o
        seu progresso — sem isso, o curso não saberia onde você parou.
      </p>
      <p>
        <strong>Quando você manda uma dúvida:</strong> o texto da pergunta, para
        poder ser respondida. Se a resposta servir para mais gente, a pergunta
        pode ir para a página pública <a href="/duvidas">Dúvidas respondidas</a>
        {' '}— <strong>nunca com o seu nome</strong>, e com a pergunta revisada
        quando ela trouxer algum dado seu. Isso nunca é automático: depende de
        uma decisão de {LEGAL.responsavel}, e basta pedir para sair.
      </p>
      <p>
        <strong>Quando você escreve:</strong> o texto das tarefas das músicas,
        que são as perguntas sem gabarito. Fica guardado na sua conta para
        seguir com você de um aparelho para outro — antes ficava só no
        navegador e se perdia na troca de celular. Ninguém corrige esses
        textos, e eles não são usados para mais nada.
      </p>
      <p>
        <strong>Quando você escolhe:</strong> o curso, o sotaque do áudio e a
        trilha. E, se você marcar a caixa, o seu consentimento para receber
        novidades por e-mail, com a data em que você deu esse consentimento.
      </p>
      <p>
        <strong>Quando você assina:</strong> o plano, o estado dele, até quando
        vale, e uma referência da assinatura na {LEGAL.pagamento.nome}.{' '}
        <strong>Nenhum dado de cartão passa por aqui</strong> — a cobrança
        acontece inteira no site da {LEGAL.pagamento.nome}, e o que chega até
        nós é um aviso dizendo que a compra aconteceu, com o e-mail de quem
        comprou.
      </p>

      <h2>O que a gente não guarda</h2>
      <ul>
        <li>
          <strong>A sua voz.</strong> O botão de gravar usa o microfone do seu
          navegador, guarda o áudio na memória da página para você ouvir, e
          descarta quando você sai. Nada é enviado nem armazenado.
        </li>
        <li>
          <strong>O seu cartão.</strong> Nunca chega aqui. Veja acima.
        </li>
        <li>
          <strong>A sua navegação, se você recusou o pixel.</strong> Não há
          Google Analytics nem mapa de calor em nenhuma hipótese. Se você
          aceitou, o pixel do Facebook registra as páginas que você abre aqui,
          o cadastro e o clique no botão de pagar — veja abaixo.
        </li>
      </ul>

      <h2>O pixel do Facebook, e como dizer não</h2>
      <p>
        Na primeira visita aparece um aviso com dois botões do mesmo tamanho:
        <strong>Recusar</strong> e <strong>Aceitar</strong>. Enquanto você não
        responde, <strong>nada é carregado</strong> — continuar navegando não
        conta como sim.
      </p>
      <ul>
        <li>
          <strong>Se você recusar</strong>, o seu navegador não baixa arquivo
          nenhum do Facebook e nada sobre você é enviado para lá. O curso
          funciona exatamente igual: o pixel não abre nem fecha nada aqui
          dentro.
        </li>
        <li>
          <strong>Se você aceitar</strong>, o pixel registra as páginas que
          você abre no {LEGAL.produto}, o momento em que você cria a conta e o
          clique no botão de pagar. A compra em si acontece no site da Kiwify
          e o pixel não a enxerga. O Facebook recebe esses eventos junto com o
          seu endereço IP e o identificador do seu navegador, e os usa também
          para os fins dele — por isso pedimos antes.
        </li>
        <li>
          <strong>Para mudar de ideia</strong>, use o botão logo abaixo. Ele
          apaga a escolha guardada neste navegador e o aviso volta na hora,
          para você responder de novo — sem mexer em configuração nenhuma e
          sem derrubar o seu login. Se um dia entrar outra ferramenta de
          medição, perguntamos tudo outra vez: o seu "sim" vale para o que
          estava escrito quando você o deu.
        </li>
      </ul>
      {/*
        * Um <div>, e não um <p>: o botão mostra a confirmação dentro de um
        * <p role="status">, e parágrafo dentro de parágrafo é HTML inválido —
        * o React reclamava no console e o navegador fecharia o de fora antes
        * do de dentro. A margem é a mesma de .legal p, para o espaçamento da
        * página não mudar.
        */}
      <div style={{ margin: '0 0 1rem' }}>
        <BotaoDeCookies />
      </div>
      <p>
        A base legal aqui é o seu consentimento (LGPD, art. 7º, I), que é por
        isso que ele pode ser recusado e revogado sem perder nada do curso.
      </p>

      <h2>Cookies e o que fica no seu navegador</h2>
      <p>O que existe:</p>
      <ul>
        <li>
          <code>lk_consentimento</code> — a sua resposta ao aviso acima, com a
          data. Guardado no seu navegador para não perguntarmos de novo a cada
          visita.
        </li>
        <li>
          <code>lk_origem</code> — de qual link você chegou (de qual anúncio,
          ou de qual site, quando não havia anúncio), guardado por{' '}
          <strong>até 30 dias</strong> e anexado à sua conta se você se
          cadastrar nesse prazo. É como sabemos o que funciona sem depender
          do Facebook.
          <br />
          Três coisas sobre ele, porque trinta dias é bastante tempo: não tem
          identificador nenhum dentro, só o nome da campanha ou o endereço do
          site (<code>instagram.com</code>, e nunca a página inteira, que
          costuma trazer a busca que você fez); ele <em>expira sozinho</em>{' '}
          depois do prazo; e ele não acompanha você por outros sites, que é
          por isso que não depende do aviso acima.
        </li>
        <li>
          <code>_fbp</code> — do Facebook, criado apenas se você aceitar.
        </li>
        <li>
          <code>lk_student</code> — o cookie que mantém você logado. É assinado,
          dura 90 dias e não pode ser lido por JavaScript.
        </li>
        <li>
          <code>lk_session</code> — o mesmo, para o painel do professor.
        </li>
        <li>
          <code>lk_trilha</code> e <code>lk_progress</code> — guardados no seu
          próprio navegador para lembrar a trilha escolhida e o progresso
          local. Não chegam ao servidor.
        </li>
        <li>
          <code>lk_musica_…</code> — uma cópia de emergência do que você
          escreveu nas tarefas, criada <em>só</em> quando o salvamento falha,
          para o texto não se perder. Ela é apagada do navegador na primeira
          vez que o texto chega ao servidor.
        </li>
      </ul>

      <h2>Com quem a gente divide</h2>
      <p>
        Não vendemos nem trocamos os seus dados com ninguém. Eles passam por
        quem é preciso para o site existir — e, <em>se você aceitou o aviso</em>,
        pelo Facebook:
      </p>
      <ul>
        <li>
          <strong>Meta (Facebook)</strong> — <strong>só se você aceitou</strong>.
          Recebe os eventos descritos acima com o seu IP e o identificador do
          seu navegador, e os usa também para os fins dele. Não mandamos o seu
          nome, o seu e-mail nem o que você estudou. Se você recusou, o
          Facebook não recebe nada.
        </li>
        <li>
          <strong>Vercel</strong> — hospeda o site e guarda registros técnicos
          de acesso, como qualquer servidor.
        </li>
        <li>
          <strong>Neon</strong> — é onde o banco de dados mora. O servidor
          fica em São Paulo.
        </li>
        <li>
          <strong>Resend</strong> — é quem entrega os e-mails que o site
          manda: o aviso de acesso liberado depois da compra, e os avisos de
          conta. Recebe o seu e-mail e o texto da mensagem. Enquanto não há
          e-mail a enviar, ela não recebe nada.
        </li>
        <li>
          <strong>{LEGAL.pagamento.nome}</strong> — processa o pagamento e nos
          avisa o resultado. Só entra em cena se você assinar.
        </li>
        <li>
          <strong>YouTube</strong> — as músicas tocam no player do YouTube, pelo
          endereço <code>youtube-nocookie.com</code>, que não planta cookie de
          rastreio antes de você dar play. O script do player, esse sim, é
          carregado do YouTube, e nisso o Google enxerga o seu acesso — é o
          preço de assistir ao vídeo no canal de quem o publicou, que é a única
          forma legal de usá-lo.
        </li>
      </ul>
      <p>
        As fontes do site são servidas do próprio domínio. Elas vêm do Google
        Fonts, mas são baixadas na hora de publicar o site, não quando você o
        visita — o seu navegador não fala com o Google por causa da tipografia.
      </p>

      <h2>Para fora do Brasil</h2>
      <p>
        Parte dos serviços acima fica fora do país, então os seus dados
        atravessam a fronteira. A LGPD chama isso de{' '}
        <strong>transferência internacional</strong> (art. 33) e exige que
        você saiba disso.
      </p>
      <ul>
        <li>
          <strong>Fica no Brasil:</strong> o banco de dados (Neon, em São
          Paulo) — ou seja, a sua conta, o seu progresso e as suas respostas.
          E a {LEGAL.pagamento.nome}, que é brasileira.
        </li>
        <li>
          <strong>Sai do Brasil:</strong> a hospedagem (Vercel) e os registros
          técnicos de acesso dela; o envio de e-mail (Resend); e, se você
          aceitou o cookie de anúncio, os eventos que vão para a Meta. O
          player do YouTube também é do Google. Todas são empresas dos Estados
          Unidos.
        </li>
      </ul>
      <p>
        A transferência acontece porque ela é necessária para executar o
        contrato que você fez com a gente — o site precisa de um servidor, e a
        compra precisa de um e-mail de confirmação (LGPD, art. 33, II, "c"). No
        caso do cookie de anúncio, a base é o seu consentimento (art. 33, VIII),
        e é por isso que ele pode ser recusado sem perder nada.
      </p>

      <h2>Por quanto tempo</h2>
      <p>
        Enquanto a sua conta existir. Se você pedir para apagar, apagamos o seu
        cadastro, o seu progresso, as suas respostas e os avisos de pagamento
        ligados ao seu e-mail. Os registros técnicos da Vercel seguem a política
        de retenção deles, que não controlamos.
      </p>
      <p>
        Uma ressalva honesta sobre <strong>cópias de segurança</strong>: o
        responsável guarda cópias do banco fora do servidor, para o caso de
        perda ou erro, e uma cópia feita antes do seu pedido pode conter os
        seus dados por mais algum tempo. Elas não são usadas para nada além de
        restaurar o serviço, e a exclusão é aplicada na próxima cópia.
      </p>

      <h2>Os seus direitos</h2>
      <p>
        A Lei Geral de Proteção de Dados te dá o direito de saber o que
        guardamos, corrigir o que está errado, pedir uma cópia e pedir que tudo
        seja apagado. Para qualquer um deles, <Contato />. A gente responde no
        prazo da lei.
      </p>
      <p>
        Você também pode fazer boa parte disso sozinho: a sua senha e o seu
        código de recuperação você troca em Minha conta, e o consentimento da
        newsletter você desmarca quando quiser.
      </p>

      <h2>Crianças</h2>
      <p>
        A LGPD chama de <strong>criança</strong> quem tem menos de 12 anos
        (art. 14, seguindo o ECA), e o tratamento dos dados dela exige
        consentimento específico de um dos pais ou do responsável. O site não
        é feito para crianças, não pede idade e não tem como verificar a de
        ninguém.
      </p>
      <p>
        Se você é pai, mãe ou responsável por uma criança que criou conta
        aqui, <Contato /> e a gente apaga a conta e tudo que está ligado
        a ela.
      </p>

      <h2>Quando isto mudar</h2>
      <p>
        A data no topo é a da última mudança. Se mudar algo importante — um
        serviço novo no meio do caminho, um dado novo sendo guardado —, a data
        muda junto, e quem tiver conta é avisado.
      </p>
    </PaginaLegal>
  )
}
