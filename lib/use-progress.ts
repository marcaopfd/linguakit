'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

type LessonRow = { moduleId: string; unitIndex: number }

/**
 * Completed unit indexes for one module.
 *
 * Teacher browsing (no studentId) keeps using localStorage — it is a personal
 * scratch pad and never leaves the machine. The student portal reads and
 * writes the database instead, so progress follows the student across devices
 * and two students sharing one browser never see each other's checkmarks.
 */
export function useModuleProgress(modId: string, progressKey: string, studentId?: string) {
  const [done, setDone] = useState<number[]>([])

  /**
   * O que ESTA aba acabou de marcar, por módulo.
   *
   * A leitura do servidor chega depois do clique com alguma frequência: a
   * pessoa termina a unidade, `markDone` grava, a tela navega, e a próxima
   * tela pede a lista inteira de novo. Se a gravação ainda não tivesse
   * batido no banco, a resposta vinha sem a unidade de agora e o `setDone`
   * APAGAVA o certinho que a pessoa tinha acabado de ganhar — o trabalho
   * sumia da tela na frente dela, e só voltava no próximo carregamento.
   *
   * Guardado por módulo porque o `done` é de um módulo só: misturar índices
   * de módulos diferentes marcaria unidade que ninguém fez.
   */
  const marcadosAqui = useRef<Map<string, Set<number>>>(new Map())

  useEffect(() => {
    let cancelled = false

    if (studentId) {
      fetch(`/api/progress?studentId=${encodeURIComponent(studentId)}`)
        .then(r => r.json())
        .then((data: { lessons?: LessonRow[] }) => {
          if (cancelled) return
          const doServidor = (data.lessons ?? []).filter(l => l.moduleId === modId).map(l => l.unitIndex)
          const daqui = marcadosAqui.current.get(modId) ?? new Set<number>()
          setDone([...new Set([...doServidor, ...daqui])])
        })
        .catch(() => {})
      return () => { cancelled = true }
    }

    try {
      const saved = localStorage.getItem(progressKey)
      if (saved) setDone(JSON.parse(saved)[modId] ?? [])
    } catch {}
    return () => { cancelled = true }
  }, [modId, progressKey, studentId])

  /**
   * Marca a unidade e devolve se ela FOI GRAVADA.
   *
   * Devolve promessa porque quem chama costuma navegar logo em seguida, e
   * esperar a gravação terminar antes de sair é o que separa "o certinho
   * aparece" de "o certinho aparece às vezes". Erro de rede devolve `false`
   * sem jogar: a tela já mostrou o certinho, e insistir com um alerta no
   * fim de uma lição é castigar quem acabou de estudar.
   */
  const markDone = useCallback(async (unitIndex: number): Promise<boolean> => {
    setDone(prev => (prev.includes(unitIndex) ? prev : [...prev, unitIndex]))

    const jaMarcados = marcadosAqui.current.get(modId) ?? new Set<number>()
    jaMarcados.add(unitIndex)
    marcadosAqui.current.set(modId, jaMarcados)

    if (studentId) {
      try {
        const r = await fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId, moduleId: modId, unitIndex }),
        })
        return r.ok
      } catch {
        return false
      }
    }

    try {
      const saved = localStorage.getItem(progressKey)
      const all = saved ? JSON.parse(saved) : {}
      const modProgress: number[] = all[modId] ?? []
      if (!modProgress.includes(unitIndex)) modProgress.push(unitIndex)
      all[modId] = modProgress
      localStorage.setItem(progressKey, JSON.stringify(all))
      return true
    } catch {
      return false
    }
  }, [modId, progressKey, studentId])

  return { done, markDone }
}
