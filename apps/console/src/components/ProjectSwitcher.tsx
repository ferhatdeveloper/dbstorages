import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Loader2, Pencil, Plus } from 'lucide-react'
import { useLocale } from '@graphcore/shared'
import { apiService } from '../services/api'

const STORAGE_KEY = 'graphcore_active_project'

export function getActiveProjectId(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}

export function setActiveProjectId(id: string) {
  localStorage.setItem(STORAGE_KEY, id)
  window.dispatchEvent(new CustomEvent('graphcore:project', { detail: { id } }))
}

type Project = { id: string; name: string; env?: string; tenantId?: string }

/**
 * Compact project switcher for the Studio sidebar.
 */
const ProjectSwitcher: React.FC = () => {
  const { t } = useLocale()
  const [projects, setProjects] = useState<Project[]>([])
  const [activeId, setActiveId] = useState<string | null>(getActiveProjectId())
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const applyList = useCallback((list: Project[]) => {
    setProjects(list)
    if (!list.length) return
    const current = getActiveProjectId()
    const valid = current && list.some((p) => p.id === current)
    if (!valid) {
      setActiveProjectId(list[0].id)
      setActiveId(list[0].id)
    } else {
      setActiveId(current)
    }
  }, [])

  const reload = useCallback(async () => {
    const res = await apiService.getProjects()
    applyList(res.projects || [])
  }, [applyList])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await apiService.getProjects()
        if (cancelled) return
        applyList(res.projects || [])
      } catch (err: any) {
        if (!cancelled) setError(err?.message || t('project.loadError'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applyList, t])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const active = projects.find((p) => p.id === activeId) || projects[0]

  const select = (id: string) => {
    setActiveProjectId(id)
    setActiveId(id)
    setOpen(false)
  }

  const renameActive = async () => {
    if (!active) return
    const name = window.prompt(t('project.renamePrompt'), active.name)
    if (!name || !name.trim() || name.trim() === active.name) return
    setBusy(true)
    setError(null)
    try {
      await apiService.updateProject(active.id, { name: name.trim() })
      await reload()
    } catch (err: any) {
      setError(err?.message || t('project.renameFailed'))
    } finally {
      setBusy(false)
    }
  }

  const createProject = async () => {
    setBusy(true)
    setError(null)
    try {
      let tenantId = active?.tenantId
      if (!tenantId) {
        const m = await apiService.getMemberships()
        tenantId = m.memberships?.[0]?.tenant_id || m.memberships?.[0]?.tenantId
      }
      if (!tenantId) {
        setError(t('project.noTenant'))
        return
      }
      const name = window.prompt(
        t('project.createNamePrompt'),
        t('project.createNameDefault')
      )
      if (!name?.trim()) return
      const env =
        window.prompt(t('project.envPrompt'), active?.env || 'dev') || 'dev'
      const res = await apiService.createProject({
        tenantId,
        name: name.trim(),
        env: env.trim() || 'dev',
      })
      const created = res.project
      if (created?.id) {
        setActiveProjectId(created.id)
        setActiveId(created.id)
      }
      await reload()
      setOpen(false)
    } catch (err: any) {
      setError(err?.message || t('project.createFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (error && !projects.length) {
    return (
      <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        {error}
      </div>
    )
  }

  if (!projects.length) {
    return (
      <div className="rounded-md border border-dashed border-slate-200 px-2.5 py-2 text-[11px] text-slate-500 dark:border-slate-700">
        <p className="mb-2">{t('project.empty')}</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void createProject()}
          className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2 py-1 text-[11px] font-medium text-white dark:bg-red-600"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
          {t('project.create')}
        </button>
        {error && <p className="mt-1 text-amber-700 dark:text-amber-300">{error}</p>}
      </div>
    )
  }

  const envLabel = String(active?.env || 'dev').toLowerCase()

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-left transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:bg-slate-800"
      >
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">
            {active?.name || t('project.fallbackName')}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {envLabel}
            </span>
          </div>
        </div>
        {busy ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="max-h-48 overflow-auto py-1">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => select(p.id)}
                className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${
                  p.id === active?.id
                    ? 'bg-blue-50 text-blue-900 dark:bg-red-600/15 dark:text-red-300'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="font-medium">{p.name}</div>
                <div className="text-[10px] uppercase tracking-wide text-slate-400">
                  {p.env || 'dev'}
                </div>
              </button>
            ))}
          </div>
          <div className="flex border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={busy || !active}
              onClick={() => void renameActive()}
              className="flex flex-1 items-center justify-center gap-1 px-2 py-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3 w-3" /> {t('project.rename')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void createProject()}
              className="flex flex-1 items-center justify-center gap-1 border-l border-slate-100 px-2 py-2 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40 dark:border-slate-800 dark:text-red-400 dark:hover:bg-red-600/10"
            >
              <Plus className="h-3 w-3" /> {t('project.new')}
            </button>
          </div>
          {error && (
            <p className="border-t border-amber-100 px-2 py-1.5 text-[10px] text-amber-800 dark:border-amber-900 dark:text-amber-200">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default ProjectSwitcher
