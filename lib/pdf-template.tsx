import {
  Document, Page, View, StyleSheet,
} from '@react-pdf/renderer'
import { Module, Unit } from './curriculum'
import { girar, girosDoBloco } from './girar'
import { T } from './pdf-texto'
import { SITE_HOST } from './site'

// ── Styles ──────────────────────────────────────────────────────────────────

const S = StyleSheet.create({
  page: { fontFamily: 'Helvetica', fontSize: 10, color: '#1a1814', backgroundColor: '#faf8f3', padding: '2cm 2cm 1.5cm' },
  // Header
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, paddingBottom: 10, borderBottomWidth: 1.5, borderBottomColor: '#1a1814' },
  headerTitle: { fontFamily: 'Helvetica-Bold', fontSize: 20, letterSpacing: -0.5 },
  headerSub: { fontSize: 9, color: '#8a8578', marginTop: 2 },
  headerBadge: { fontFamily: 'Helvetica-Bold', fontSize: 28, color: '#1a1814' },
  // Section headings
  sectionLabel: { fontFamily: 'Helvetica-Bold', fontSize: 7.5, textTransform: 'uppercase', letterSpacing: 1.2, color: '#8a8578', marginBottom: 6, marginTop: 14 },
  // Vocab
  vocabGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  vocabCard: { width: '48%', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2ddd4', borderRadius: 5, padding: 7, marginBottom: 5 },
  vocabPt: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: '#1a1814', marginBottom: 1 },
  vocabEn: { fontSize: 8.5, color: '#8a8578', marginBottom: 3 },
  vocabEx: { fontSize: 8, color: '#3d3a34', fontStyle: 'italic' },
  vocabExEn: { fontSize: 7.5, color: '#8a8578' },
  // Grammar
  grammarBox: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2ddd4', borderRadius: 6, overflow: 'hidden', marginBottom: 4 },
  grammarHeader: { backgroundColor: '#1a1814', padding: '8 10', marginBottom: 0 },
  grammarHeaderTitle: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: '#faf8f3', marginBottom: 2 },
  grammarHeaderSub: { fontSize: 8.5, color: 'rgba(250,248,243,0.65)' },
  grammarBody: { padding: '8 10' },
  grammarStructure: { fontFamily: 'Helvetica', fontSize: 9, backgroundColor: '#f3f0e8', borderWidth: 1, borderColor: '#e2ddd4', borderRadius: 4, padding: '4 7', marginBottom: 7, color: '#2d6a4f' },
  grammarExRow: { flexDirection: 'row', paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: '#e2ddd4' },
  grammarExPt: { fontFamily: 'Helvetica-Bold', fontSize: 9, flex: 1 },
  grammarExEn: { fontSize: 9, color: '#8a8578', flex: 1 },
  // Mistakes
  mistakeRow: { marginBottom: 5, backgroundColor: '#fdecea', borderRadius: 5, padding: '5 8' },
  mistakeWrong: { fontSize: 9, color: '#c0392b', fontFamily: 'Helvetica-Bold', textDecoration: 'line-through', marginBottom: 2 },
  mistakeCorrect: { fontSize: 9, color: '#2d6a4f', fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  mistakeNote: { fontSize: 8, color: '#3d3a34', marginTop: 1 },
  // Dialogue
  dialogueLine: { flexDirection: 'row', gap: 7, marginBottom: 6, alignItems: 'flex-start' },
  dialogueAvatar: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#1a1814', flexShrink: 0 },
  dialogueAvatarB: { backgroundColor: '#c9a84c' },
  dialoguePt: { fontFamily: 'Helvetica-Bold', fontSize: 9.5, marginBottom: 1 },
  dialogueEn: { fontSize: 8.5, color: '#8a8578' },
  // Exercises
  exBlock: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2ddd4', borderRadius: 5, padding: '8 10', marginBottom: 7 },
  exType: { fontFamily: 'Helvetica-Bold', fontSize: 7, textTransform: 'uppercase', letterSpacing: 0.8, color: '#8a8578', marginBottom: 3 },
  exInstruction: { fontSize: 8.5, color: '#3d3a34', marginBottom: 6 },
  exItem: { fontSize: 9.5, marginBottom: 4 },
  exBlank: { color: '#8a8578', borderBottomWidth: 1, borderBottomColor: '#8a8578' },
  exOptRow: { flexDirection: 'row', gap: 10, marginTop: 2, flexWrap: 'wrap' },
  exOpt: { fontSize: 8.5, borderWidth: 1, borderColor: '#e2ddd4', borderRadius: 4, padding: '2 6', backgroundColor: '#fff' },
  // Culture
  cultureBox: { backgroundColor: '#fdf3dc', borderWidth: 1, borderColor: '#e8d48a', borderRadius: 6, padding: '8 10' },
  cultureTitle: { fontFamily: 'Helvetica-Bold', fontSize: 10, color: '#1a1814', marginBottom: 5 },
  cultureText: { fontSize: 9, color: '#6b4f0d', lineHeight: 1.6 },
  // Teacher tip
  tipBox: { backgroundColor: '#edf7ed', borderWidth: 1, borderColor: '#b7e4c7', borderRadius: 5, padding: '6 9', marginTop: 8 },
  tipLabel: { fontFamily: 'Helvetica-Bold', fontSize: 7, textTransform: 'uppercase', letterSpacing: 0.8, color: '#2d6a4f', marginBottom: 3 },
  tipText: { fontSize: 8.5, color: '#1f6b2e', lineHeight: 1.5 },
  // Footer
  footer: { position: 'absolute', bottom: '1cm', left: '2cm', right: '2cm', flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.5, borderTopColor: '#e2ddd4', paddingTop: 5 },
  footerText: { fontSize: 7.5, color: '#8a8578' },
})

// ── As palavras da folha ─────────────────────────────────────────────────────

/**
 * Os títulos do PDF, no idioma de quem LÊ.
 *
 * O arquivo saía inteiro em inglês — "Learning Objectives", "Common
 * Mistakes", "Answer:" — para os dois cursos. Quem estuda inglês aqui é
 * brasileiro e está no módulo A1: a folha que ele imprime para estudar
 * offline vinha rotulada num idioma que ele ainda não lê. (Nos dados, "pt" é
 * sempre o idioma ENSINADO e "en" o do aluno; ver o topo de curriculum-en.)
 *
 * Quem faz o curso de português lê inglês, e para esse os títulos em inglês
 * já estavam certos — por isso os dois conjuntos, e não uma tradução só.
 */
const PALAVRAS = {
  /** Curso de inglês: quem lê é brasileiro. */
  en: {
    objetivos: 'Objetivos desta unidade',
    vocabulario: 'Vocabulário',
    gramatica: 'Gramática',
    erros: 'Erros comuns',
    dialogo: 'Diálogo',
    exercicios: 'Exercícios',
    cultura: 'Nota cultural',
    resposta: 'Resposta:',
    unidadeDe: (i: number, n: number) => `Unidade ${i} de ${n}`,
    subtitulo: 'Diálogo e exercícios',
    errado: 'Errado:',
    certo: 'Certo:',
    pagina: (p: number, total: number) => `p. ${p} de ${total}`,
  },
  /** Curso de português: quem lê é estrangeiro. */
  pt: {
    objetivos: 'Learning objectives',
    vocabulario: 'Vocabulary',
    gramatica: 'Grammar',
    erros: 'Common mistakes',
    dialogo: 'Dialogue',
    exercicios: 'Exercises',
    cultura: 'Cultural note',
    resposta: 'Answer:',
    unidadeDe: (i: number, n: number) => `Unit ${i} of ${n}`,
    subtitulo: 'Dialogue and exercises',
    errado: 'Wrong:',
    certo: 'Right:',
    pagina: (p: number, total: number) => `p. ${p} of ${total}`,
  },
} as const

// ── Component ────────────────────────────────────────────────────────────────

interface Props {
  mod: Module
  unit: Unit
  unitIndex: number
  /** O curso: 'en' é o de inglês, lido por brasileiros. */
  course: 'en' | 'pt'
}

/**
 * A unidade em papel.
 *
 * Três decisões que não se veem no código:
 *
 *   - NENHUM EMOJI, e nenhum caractere fora do Latin-1. A Helvetica do PDF
 *     não os desenha e os descarta calada — ver lib/pdf-texto.tsx, onde isso
 *     está medido. Todo texto passa por `<T>`, que peneira.
 *   - A DICA DO PROFESSOR fica fora. Ela é escrita para quem dá aula
 *     ("Remind students that...") e este arquivo é baixado pelo aluno, de
 *     dentro da lição dele. Para voltar, basta um `teacher` nas props.
 *   - AS ALTERNATIVAS GIRAM com as mesmas sementes da tela (ver
 *     components/LessonPageView.tsx e lib/girar.ts), porque o papel e a tela
 *     mostram o mesmo exercício: em ordens diferentes, quem estuda nos dois
 *     acha que está vendo outro item.
 */
export function UnitPDF({ mod, unit, unitIndex, course }: Props) {
  const p = PALAVRAS[course]
  const rodape = (titulo: string) => (
    <View style={S.footer} fixed>
      <T
        style={S.footerText}
        render={({ pageNumber, totalPages }) => `${titulo} (${p.pagina(pageNumber, totalPages)})`}
      />
      <T style={S.footerText}>by Marcos · {SITE_HOST}</T>
    </View>
  )

  return (
    <Document title={`LinguaKit — ${mod.label} Unit ${unitIndex + 1}: ${unit.title}`} author="LinguaKit by Marcos">

      {/* ── PÁGINA 1: vocabulário, gramática e erros comuns ── */}
      <Page size="A4" style={S.page}>
        <View style={S.header}>
          <View>
            <T style={S.headerTitle}>LinguaKit</T>
            <T style={S.headerSub}>{mod.label} · {mod.name} · {p.unidadeDe(unitIndex + 1, mod.units.length)}</T>
            <T style={{ fontFamily: 'Helvetica-Bold', fontSize: 14, marginTop: 4 }}>{unit.title}</T>
            <T style={{ fontSize: 9, color: '#8a8578', marginTop: 2 }}>{unit.sub} · {unit.duration}</T>
          </View>
          <T style={S.headerBadge}>{mod.label}</T>
        </View>

        <T style={S.sectionLabel}>{p.objetivos}</T>
        <View style={{ backgroundColor: '#d8f3dc', borderRadius: 5, padding: '6 10', marginBottom: 4 }}>
          {unit.objectives.map((obj, i) => (
            <T key={i} style={{ fontSize: 9, color: '#2d6a4f', marginBottom: 2 }}>-  {obj}</T>
          ))}
        </View>

        <T style={S.sectionLabel}>{p.vocabulario}</T>
        <View style={S.vocabGrid}>
          {unit.vocabulary.map((v, i) => (
            <View key={i} style={S.vocabCard}>
              <T style={S.vocabPt}>{v.pt}</T>
              <T style={S.vocabEn}>{v.en}</T>
              <T style={S.vocabEx}>{v.ex}</T>
              <T style={S.vocabExEn}>{v.exEn}</T>
            </View>
          ))}
          {unit.extraVocab?.map((v, i) => (
            <View key={`ex-${i}`} style={[S.vocabCard, { borderStyle: 'dashed', borderColor: '#c9a84c' }]}>
              <T style={S.vocabPt}>{v.pt}</T>
              <T style={S.vocabEn}>{v.en}</T>
              <T style={S.vocabEx}>{v.ex}</T>
              <T style={S.vocabExEn}>{v.exEn}</T>
            </View>
          ))}
        </View>

        <T style={S.sectionLabel}>{p.gramatica} — {unit.grammar.title}</T>
        <View style={S.grammarBox}>
          <View style={S.grammarHeader}>
            <T style={S.grammarHeaderTitle}>{unit.grammar.title}</T>
            <T style={S.grammarHeaderSub}>{unit.grammar.explain}</T>
          </View>
          <View style={S.grammarBody}>
            {/* A estrutura é onde moram as setas: "Eu + sou -> Eu sou". */}
            <T style={S.grammarStructure}>{unit.grammar.structure}</T>
            {[...unit.grammar.examples, ...(unit.grammar.extendedExamples ?? [])].map((ex, i, todos) => (
              <View key={i} style={[S.grammarExRow, i === todos.length - 1 ? { borderBottomWidth: 0 } : {}]}>
                <T style={S.grammarExPt}>{ex.pt}</T>
                <T style={S.grammarExEn}>{ex.en}</T>
              </View>
            ))}
          </View>
        </View>

        {unit.commonMistakes && unit.commonMistakes.length > 0 && (
          <>
            <T style={S.sectionLabel}>{p.erros}</T>
            {unit.commonMistakes.map((m, i) => (
              <View key={i} style={S.mistakeRow}>
                {/* Era ✓ e ✗. Os dois viram byte de controle na Helvetica:
                    o aluno via duas frases parecidas sem saber qual é qual. */}
                <T style={S.mistakeWrong}>{p.errado} {m.wrong}</T>
                <T style={S.mistakeCorrect}>{p.certo} {m.correct}</T>
                {(m.note || m.en) && <T style={S.mistakeNote}>{m.note ?? m.en}</T>}
              </View>
            ))}
          </>
        )}

        {rodape(`LinguaKit — ${mod.label} · ${unit.title}`)}
      </Page>

      {/* ── PÁGINA 2: diálogo, exercícios e nota cultural ── */}
      <Page size="A4" style={S.page}>
        <View style={S.header}>
          <View>
            <T style={S.headerTitle}>LinguaKit</T>
            <T style={S.headerSub}>{mod.label} · {unit.title} — {p.subtitulo}</T>
          </View>
          <T style={S.headerBadge}>{mod.label}</T>
        </View>

        <T style={S.sectionLabel}>{p.dialogo} — {unit.dialogue.scene}</T>
        <View style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2ddd4', borderRadius: 6, padding: '8 10', marginBottom: 4 }}>
          <T style={{ fontSize: 8, color: '#8a8578', fontStyle: 'italic', marginBottom: 7 }}>{unit.dialogue.scene}</T>
          {unit.dialogue.lines.map((line, i) => (
            <View key={i} style={S.dialogueLine}>
              <View style={[S.dialogueAvatar, line.sp === 'b' ? S.dialogueAvatarB : {}]} />
              <View style={{ flex: 1 }}>
                <T style={S.dialoguePt}>{line.pt}</T>
                <T style={S.dialogueEn}>{line.en}</T>
              </View>
            </View>
          ))}
        </View>

        <T style={S.sectionLabel}>{p.exercicios}</T>
        {unit.exercises.map((ex, ei) => (
          <Bloco key={`c${ei}`} ex={ex} prefixo={`c${ei}`} resposta={p.resposta} />
        ))}
        {unit.extraExercises?.map((ex, ei) => (
          <Bloco key={`x${ei}`} ex={ex} prefixo={`x${ei}`} resposta={p.resposta} />
        ))}

        <T style={S.sectionLabel}>{p.cultura}</T>
        <View style={S.cultureBox}>
          <T style={S.cultureTitle}>{unit.culture.title}</T>
          <T style={S.cultureText}>{unit.culture.text}</T>
        </View>

        {rodape(`LinguaKit — ${mod.label} · ${unit.title}`)}
      </Page>

    </Document>
  )
}

/**
 * Um bloco de exercícios, com as alternativas na MESMA ordem da tela.
 *
 * O prefixo (`c0`, `x1`) e a chave de cada item são os de
 * components/LessonPageView.tsx. Mudar um lado sem o outro faz o papel e a
 * tela discordarem — e aí o aluno marca "b" no papel, abre o app, e "b" é
 * outra coisa.
 */
function Bloco({ ex, prefixo, resposta }: {
  ex: Unit['exercises'][number]
  prefixo: string
  resposta: string
}) {
  const giros = girosDoBloco(ex.items.map((item, ii) => ({
    chave: `${prefixo}-${ii}-${item.q}`,
    total: Array.isArray(item.opts) ? item.opts.length : 0,
    certa: typeof item.ans === 'number' ? item.ans : 0,
  })))

  return (
    <View style={S.exBlock}>
      <T style={S.exType}>{ex.type}</T>
      <T style={S.exInstruction}>{ex.instruction}</T>
      {ex.items.map((item, ii) => (
        <View key={ii} style={{ marginBottom: 5 }}>
          <T style={S.exItem}>{ii + 1}.  {item.q}</T>
          {item.opts ? (
            <View style={S.exOptRow}>
              {girar(item.opts, giros[ii]).map(({ item: opt, original }) => (
                <T key={original} style={S.exOpt}>{opt}</T>
              ))}
            </View>
          ) : (
            <T style={{ fontSize: 9, color: '#8a8578', marginLeft: 14, marginTop: 2 }}>
              {resposta} _______________________________________________
            </T>
          )}
        </View>
      ))}
    </View>
  )
}
