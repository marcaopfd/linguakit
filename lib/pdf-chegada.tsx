import { Document, Page, View, StyleSheet } from '@react-pdf/renderer'
import { T } from './pdf-texto'
import { FRASE_DO_BALCAO, ITENS_DA_CHEGADA } from './trilhas/chegada'
import { SITE_HOST } from './site'

/**
 * O Checklist da primeira semana fora, em papel.
 *
 * Mesma A5 do Kit de bolso, pelo mesmo motivo: no celular ocupa a tela sem
 * zoom e impresso sai dois por A4. A diferença é que esta folha se ESCREVE —
 * tem caixa para riscar e linha para anotar o número que saiu do balcão —, e
 * por isso a caixa e a linha são desenhadas de verdade, não com caractere de
 * texto: o ✓ e o ☐ não existem na Helvetica do PDF (ver lib/pdf-texto.tsx) e
 * sairiam como byte de controle invisível.
 *
 * O que ela NÃO faz é dizer o que o país exige. Ver lib/trilhas/chegada.ts: o
 * aviso "confirme na fonte oficial" é parte do conteúdo, não enfeite.
 */

const TINTA = '#14170f'
const CREME = '#f4f4ec'
const PAPEL = '#ffffff'
const BORDA = '#e0e0d3'
const CINZA = '#656b5b'
const LIMAO = '#cbf24d'
const AVISO = '#6d530c'
const AVISO_BG = '#f8efd2'

const S = StyleSheet.create({
  page: { fontFamily: 'Helvetica', fontSize: 9, color: TINTA, backgroundColor: CREME, padding: '1.2cm 1.1cm 1.1cm' },

  capa: { backgroundColor: TINTA, borderRadius: 8, padding: '14 14 16', marginBottom: 12 },
  capaSelo: { alignSelf: 'flex-start', backgroundColor: LIMAO, color: TINTA, fontFamily: 'Helvetica-Bold', fontSize: 7, letterSpacing: 1, padding: '3 7', borderRadius: 20, marginBottom: 8 },
  capaTitulo: { fontFamily: 'Helvetica-Bold', fontSize: 18, color: CREME, letterSpacing: -0.4 },
  capaSub: { fontSize: 8.5, color: 'rgba(244,244,236,0.7)', marginTop: 4, lineHeight: 1.4 },

  item: { flexDirection: 'row', gap: 8, backgroundColor: PAPEL, borderWidth: 1, borderColor: BORDA, borderRadius: 5, padding: '7 8', marginBottom: 5 },
  // A caixa de riscar, desenhada: quadrado vazio de verdade.
  caixa: { width: 11, height: 11, borderWidth: 1, borderColor: CINZA, borderRadius: 2, marginTop: 1, flexShrink: 0 },
  corpo: { flex: 1 },
  tarefa: { fontFamily: 'Helvetica-Bold', fontSize: 10, color: TINTA },
  porque: { fontSize: 8, color: CINZA, marginTop: 2, lineHeight: 1.4 },

  frase: { flexDirection: 'row', gap: 5, marginTop: 4, alignItems: 'baseline' },
  fraseSelo: { fontFamily: 'Helvetica-Bold', fontSize: 6.5, letterSpacing: 0.8, color: CINZA },
  fraseEn: { flex: 1, fontFamily: 'Helvetica-Bold', fontSize: 9.5, color: TINTA },

  varia: { fontSize: 7.5, color: AVISO, backgroundColor: AVISO_BG, borderRadius: 3, padding: '3 5', marginTop: 4, lineHeight: 1.35 },

  anote: { marginTop: 5 },
  anoteRotulo: { fontSize: 7.5, color: CINZA },
  // A linha para escrever à mão, desenhada com borda — não com underline.
  anoteLinha: { borderBottomWidth: 0.7, borderBottomColor: BORDA, height: 13 },

  balcao: { backgroundColor: TINTA, borderRadius: 6, padding: '9 10', marginTop: 8 },
  balcaoRotulo: { fontFamily: 'Helvetica-Bold', fontSize: 6.5, letterSpacing: 0.9, color: LIMAO },
  balcaoEn: { fontFamily: 'Helvetica-Bold', fontSize: 10.5, color: CREME, marginTop: 3 },
  balcaoPt: { fontSize: 8, color: 'rgba(244,244,236,0.7)', marginTop: 3, lineHeight: 1.4 },

  rodape: { position: 'absolute', bottom: '0.8cm', left: '1.1cm', right: '1.1cm', flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.5, borderTopColor: BORDA, paddingTop: 5 },
  rodapeTexto: { fontSize: 7, color: CINZA },
})

export function ChecklistDaChegadaPDF() {
  return (
    <Document title="LinguaKit — Checklist da primeira semana fora">
      <Page size="A5" style={S.page} wrap>
        <View style={S.capa}>
          <T style={S.capaSelo}>PRIMEIRA SEMANA FORA</T>
          <T style={S.capaTitulo}>Checklist prático</T>
          <T style={S.capaSub}>
            {ITENS_DA_CHEGADA.length} tarefas na ordem em que se travam uma na outra, cada
            uma com a frase que resolve o balcão.{'\n'}
            Imprima, dobre e vá riscando. As regras mudam de país: onde esta folha
            avisa, confirme na fonte oficial antes de ir.
          </T>
        </View>

        {ITENS_DA_CHEGADA.map((item, i) => (
          /*
           * O item não quebra no meio (`wrap={false}`): metade de uma tarefa
           * no pé da página é pior que uma página com espaço sobrando. Cada
           * item cabe numa A5 com folga — o maior tem cinco linhas.
           */
          <View key={item.id} style={S.item} wrap={false}>
            <View style={S.caixa} />
            <View style={S.corpo}>
              <T style={S.tarefa}>{i + 1}. {item.tarefa}</T>
              <T style={S.porque}>{item.porque}</T>

              <View style={S.frase}>
                <T style={S.fraseSelo}>DIGA</T>
                <T style={S.fraseEn}>{item.frase}</T>
              </View>

              {item.varia && <T style={S.varia}>Muda de país: {item.varia}</T>}

              {item.anote && (
                <View style={S.anote}>
                  <T style={S.anoteRotulo}>{item.anote}</T>
                  <View style={S.anoteLinha} />
                </View>
              )}
            </View>
          </View>
        ))}

        <View style={S.balcao} wrap={false}>
          <T style={S.balcaoRotulo}>A FRASE QUE VALE EM TODAS</T>
          <T style={S.balcaoEn}>{FRASE_DO_BALCAO}</T>
          <T style={S.balcaoPt}>
            Dita no começo, muda o jeito que a pessoa do outro lado fala com você.
            Ninguém se incomoda — e é mais rápido que entender pela metade.
          </T>
        </View>

        <View style={S.rodape} fixed>
          <T style={S.rodapeTexto}>LinguaKit · {SITE_HOST}</T>
          <T
            style={S.rodapeTexto}
            render={({ pageNumber, totalPages }) => `${pageNumber}/${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  )
}
