import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Copy,
  Download,
  History,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useLocale } from '@graphcore/shared'
import InstancePicker from '../components/InstancePicker'
import { useDatabaseConnections } from '../context/DatabaseConnectionsContext'
import { apiService, setActiveInstanceId } from '../services/api'

type HistoryItem = {
  id: string
  query: string
  timestamp: string
  duration: number
  success: boolean
  error?: string
}

type SavedQuery = {
  id: string
  name: string
  query: string
  description?: string
  createdAt: string
}

type QueryResult = {
  rows: Record<string, unknown>[]
  columns: string[]
  rowCount?: number
  command?: string | null
  duration?: number
  statementsRun?: number
}

const HISTORY_KEY = 'queryHistory'
const SAVED_KEY = 'savedQueries'

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}

function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const header = columns.map(esc).join(',')
  const body = rows
    .map((row) => columns.map((c) => esc(formatCell(row[c]))).join(','))
    .join('\n')
  return `${header}\n${body}`
}

const SqlEditorPage: React.FC = () => {
  const { t, locale } = useLocale()
  const { selectedConnection } = useDatabaseConnections()
  const instanceKey = selectedConnection?.id || ''

  const [sqlQuery, setSqlQuery] = useState('SELECT 1 AS ok;')
  const [queryHistory, setQueryHistory] = useState<HistoryItem[]>([])
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([])
  const [currentResult, setCurrentResult] = useState<QueryResult | null>(null)
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [isExecuting, setIsExecuting] = useState(false)
  const [showSide, setShowSide] = useState<'history' | 'saved' | null>('history')
  const [showSaveModal, setShowSaveModal] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [saveDescription, setSaveDescription] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  )

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(() => {
    try {
      const h = localStorage.getItem(HISTORY_KEY)
      if (h) setQueryHistory(JSON.parse(h))
      const s = localStorage.getItem(SAVED_KEY)
      if (s) setSavedQueries(JSON.parse(s))
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (instanceKey) setActiveInstanceId(instanceKey)
  }, [instanceKey])

  const persistHistory = (next: HistoryItem[]) => {
    setQueryHistory(next)
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 100)))
    } catch {
      /* ignore */
    }
  }

  const persistSaved = (next: SavedQuery[]) => {
    setSavedQueries(next)
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const getExecutableSql = () => {
    const el = textareaRef.current
    if (el) {
      const { selectionStart, selectionEnd } = el
      if (selectionStart !== selectionEnd) {
        const selected = sqlQuery.slice(selectionStart, selectionEnd).trim()
        if (selected) return selected
      }
    }
    return sqlQuery.trim()
  }

  const executeQuery = async () => {
    if (!instanceKey) {
      notify('error', t('common.selectDb'))
      return
    }
    const query = getExecutableSql()
    if (!query) {
      notify('error', t('sql.needQuery'))
      return
    }

    setIsExecuting(true)
    setCurrentResult(null)
    setCurrentError(null)
    setActiveInstanceId(instanceKey)
    const start = Date.now()
    const tsLocale = locale === 'de' ? 'de-DE' : locale === 'en' ? 'en-US' : 'tr-TR'

    try {
      const result = await apiService.executeSQL(query, instanceKey)
      const duration = Date.now() - start

      if (result.success && result.data) {
        const data = result.data as QueryResult
        setCurrentResult({
          rows: Array.isArray(data.rows) ? data.rows : [],
          columns: Array.isArray(data.columns) ? data.columns : [],
          rowCount: data.rowCount,
          command: data.command,
          duration: data.duration ?? duration,
          statementsRun: data.statementsRun,
        })
        persistHistory([
          {
            id: String(Date.now()),
            query,
            timestamp: new Date().toLocaleString(tsLocale),
            duration: data.duration ?? duration,
            success: true,
          },
          ...queryHistory,
        ])
        const n = Array.isArray(data.rows) ? data.rows.length : 0
        notify(
          'success',
          n > 0
            ? t('sql.rowsMs', { n, ms: data.duration ?? duration })
            : `${data.command || 'OK'} · rowCount ${data.rowCount ?? 0}`
        )
      } else {
        const errMsg =
          typeof result.error === 'string'
            ? result.error
            : (result.error as { message?: string })?.message || t('sql.runFailed')
        setCurrentError(errMsg)
        persistHistory([
          {
            id: String(Date.now()),
            query,
            timestamp: new Date().toLocaleString(tsLocale),
            duration,
            success: false,
            error: errMsg,
          },
          ...queryHistory,
        ])
        notify('error', errMsg)
      }
    } catch (error) {
      const duration = Date.now() - start
      const errorMessage =
        error instanceof Error ? error.message : t('sql.unknownError')
      setCurrentError(errorMessage)
      persistHistory([
        {
          id: String(Date.now()),
          query,
          timestamp: new Date().toLocaleString(tsLocale),
          duration,
          success: false,
          error: errorMessage,
        },
        ...queryHistory,
      ])
      notify('error', errorMessage)
    } finally {
      setIsExecuting(false)
    }
  }

  const generateFromAi = async () => {
    const prompt = aiPrompt.trim() || sqlQuery.trim()
    if (!prompt) {
      notify('error', t('sql.aiNeedPrompt'))
      return
    }
    setAiBusy(true)
    try {
      const res = await apiService.generateSQL(prompt)
      const sql = (res as any).sql || (res as any).data?.sql
      if (!sql) {
        notify('error', t('sql.aiFailed'))
        return
      }
      setSqlQuery(String(sql))
      notify('success', t('sql.aiApplied'))
    } catch (e: any) {
      notify('error', e?.message || t('sql.aiRequestFailed'))
    } finally {
      setAiBusy(false)
    }
  }

  const saveQuery = () => {
    if (!saveName.trim()) {
      notify('error', t('sql.needSaveName'))
      return
    }
    if (!sqlQuery.trim()) {
      notify('error', t('sql.emptySave'))
      return
    }
    persistSaved([
      {
        id: String(Date.now()),
        name: saveName.trim(),
        query: sqlQuery,
        description: saveDescription.trim() || undefined,
        createdAt: new Date().toISOString(),
      },
      ...savedQueries,
    ])
    setShowSaveModal(false)
    setSaveName('')
    setSaveDescription('')
    setShowSide('saved')
    notify('success', t('sql.savedOk'))
  }

  const downloadCsv = () => {
    if (!currentResult?.rows?.length || !currentResult.columns?.length) {
      notify('error', t('sql.noCsv'))
      return
    }
    const csv = toCsv(currentResult.columns, currentResult.rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `query-${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const executeRef = useRef(executeQuery)
  executeRef.current = executeQuery

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        void executeRef.current()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        setShowSaveModal(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const resultSummary = useMemo(() => {
    if (!currentResult) return ''
    const rows = currentResult.rows?.length ?? 0
    const parts = [
      rows
        ? t('sql.rowLabel', { n: rows })
        : `rowCount ${currentResult.rowCount ?? 0}`,
      currentResult.command || null,
      currentResult.duration != null ? `${currentResult.duration}ms` : null,
      currentResult.statementsRun && currentResult.statementsRun > 1
        ? t('sql.statements', { n: currentResult.statementsRun })
        : null,
    ].filter(Boolean)
    return parts.join(' · ')
  }, [currentResult, t])

  return (
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col gap-3 p-4">
      {toast && (
        <div
          className={`fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="ml-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[14rem] flex-1">
          <InstancePicker />
        </div>
        <button
          type="button"
          onClick={() => void executeQuery()}
          disabled={isExecuting || !instanceKey || !sqlQuery.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isExecuting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {t('sql.run')}
          <span className="hidden text-xs opacity-80 sm:inline">
            {t('sql.runHint')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setShowSaveModal(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Save className="h-4 w-4" /> {t('sql.save')}
        </button>
        <button
          type="button"
          onClick={() =>
            setShowSide((s) => (s === 'history' ? null : 'history'))
          }
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
            showSide === 'history'
              ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200'
              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          <History className="h-4 w-4" /> {t('sql.history')}
        </button>
        <button
          type="button"
          onClick={() => setShowSide((s) => (s === 'saved' ? null : 'saved'))}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
            showSide === 'saved'
              ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200'
              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          <Save className="h-4 w-4" /> {t('sql.saved')}
        </button>
        <button
          type="button"
          onClick={downloadCsv}
          disabled={!currentResult?.rows?.length}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Download className="h-4 w-4" /> {t('sql.csv')}
        </button>
      </div>

      {!instanceKey && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {t('sql.needInstance')}
        </p>
      )}

      <div className="flex min-h-0 flex-1 gap-3">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <div className="flex min-h-[12rem] flex-[1.1] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('sql.title')}
                </h2>
                <p className="text-[11px] text-slate-500">{t('sql.hint')}</p>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  title={t('common.clear')}
                  onClick={() => setSqlQuery('')}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title={t('common.copy')}
                  onClick={() => {
                    void navigator.clipboard.writeText(sqlQuery)
                    notify('success', t('sql.copied'))
                  }}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              value={sqlQuery}
              onChange={(e) => setSqlQuery(e.target.value)}
              spellCheck={false}
              placeholder={t('sql.placeholder')}
              className="min-h-0 flex-1 resize-none border-0 bg-transparent px-3 py-3 font-mono text-sm text-slate-900 outline-none focus:ring-0 dark:text-slate-100"
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }}
            />
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-2 dark:border-slate-800">
              <Sparkles className="h-3.5 w-3.5 text-violet-600" />
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={t('sql.aiPlaceholder')}
                className="min-w-[12rem] flex-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void generateFromAi()}
                className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
              >
                {aiBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {t('sql.aiWrite')}
              </button>
            </div>
          </div>

          <div className="flex min-h-[10rem] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('sql.result')}
              </h3>
              {resultSummary && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {resultSummary}
                </span>
              )}
            </div>

            {currentError && (
              <div className="m-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                <div className="mb-1 flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4" /> {t('common.error')}
                </div>
                <pre className="whitespace-pre-wrap font-mono text-xs">{currentError}</pre>
              </div>
            )}

            {!currentError && !currentResult && (
              <p className="p-4 text-sm text-slate-500">{t('sql.noResult')}</p>
            )}

            {currentResult && currentResult.rows.length > 0 && (
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950">
                    <tr>
                      {currentResult.columns.map((col) => (
                        <th
                          key={col}
                          className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {currentResult.rows.map((row, i) => (
                      <tr
                        key={i}
                        className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                      >
                        {currentResult.columns.map((col) => (
                          <td
                            key={col}
                            className="max-w-[20rem] truncate px-3 py-1.5 font-mono text-xs text-slate-800 dark:text-slate-200"
                            title={formatCell(row[col])}
                          >
                            {formatCell(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {currentResult && currentResult.rows.length === 0 && !currentError && (
              <p className="p-4 text-sm text-slate-600 dark:text-slate-300">
                {currentResult.command
                  ? t('sql.command', {
                      command: currentResult.command,
                      count: currentResult.rowCount ?? 0,
                    })
                  : t('sql.noRows')}
              </p>
            )}
          </div>
        </div>

        {showSide && (
          <aside className="flex w-72 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {showSide === 'history' ? t('sql.history') : t('sql.saved')}
              </h3>
              <button
                type="button"
                onClick={() => setShowSide(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {showSide === 'history' &&
                (queryHistory.length === 0 ? (
                  <p className="p-3 text-xs text-slate-500">{t('sql.historyEmpty')}</p>
                ) : (
                  queryHistory.map((item) => (
                    <div
                      key={item.id}
                      className="border-b border-slate-100 px-3 py-2 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() => setSqlQuery(item.query)}
                      >
                        <div className="flex items-center gap-1.5">
                          {item.success ? (
                            <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                          )}
                          <span className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                            {item.query}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {item.timestamp} · {item.duration}ms
                        </p>
                      </button>
                      <button
                        type="button"
                        className="mt-1 text-slate-400 hover:text-red-600"
                        onClick={() =>
                          persistHistory(queryHistory.filter((h) => h.id !== item.id))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                ))}

              {showSide === 'saved' &&
                (savedQueries.length === 0 ? (
                  <p className="p-3 text-xs text-slate-500">{t('sql.savedEmpty')}</p>
                ) : (
                  savedQueries.map((q) => (
                    <div
                      key={q.id}
                      className="border-b border-slate-100 px-3 py-2 dark:border-slate-800"
                    >
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() => setSqlQuery(q.query)}
                      >
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {q.name}
                        </p>
                        {q.description && (
                          <p className="text-[11px] text-slate-500">{q.description}</p>
                        )}
                        <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                          {q.query}
                        </p>
                      </button>
                      <button
                        type="button"
                        className="mt-1 text-slate-400 hover:text-red-600"
                        onClick={() =>
                          persistSaved(savedQueries.filter((s) => s.id !== q.id))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                ))}
            </div>
          </aside>
        )}
      </div>

      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t('sql.saveTitle')}
            </h3>
            <div className="mt-4 space-y-3">
              <label className="block text-xs text-slate-500">
                {t('sql.saveName')}
                <input
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  placeholder={t('sql.saveNamePh')}
                />
              </label>
              <label className="block text-xs text-slate-500">
                {t('sql.saveDesc')}
                <textarea
                  value={saveDescription}
                  onChange={(e) => setSaveDescription(e.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  placeholder={t('sql.saveDescPh')}
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={saveQuery}
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SqlEditorPage
