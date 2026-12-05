import React, { useCallback, useEffect, useState } from 'react'
import { LifeBuoy, Loader2, Plus, Send } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '@graphcore/shared'
import { apiService } from '../services/api'

type Ticket = {
  id: string
  subject: string
  status: string
  priority: string
  category: string
  email: string
  updated_at?: string
  created_at?: string
}

const SupportPage: React.FC = () => {
  const { t } = useLocale()
  const { user } = useAuth()
  const [rows, setRows] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<{ ticket: any; messages: any[] } | null>(
    null
  )
  const [reply, setReply] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    subject: '',
    message: '',
    category: 'general',
    priority: 'normal',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiService.supportListMine()
      setRows(res.data || [])
    } catch (e: any) {
      setError(e.message || 'Yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openTicket = async (id: string) => {
    setSelectedId(id)
    setError('')
    try {
      const res = await apiService.supportGetTicket(id)
      setDetail(res.data || null)
    } catch (e: any) {
      setError(e.message || 'Detay yüklenemedi')
    }
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await apiService.supportCreateTicket({
        ...form,
        email: user?.email || '',
        name: user?.email || '',
        source: 'console',
      })
      setShowCreate(false)
      setForm({ subject: '', message: '', category: 'general', priority: 'normal' })
      await load()
      if (res.data?.ticket?.id) await openTicket(res.data.ticket.id)
    } catch (err: any) {
      setError(err.message || 'Oluşturulamadı')
    } finally {
      setSaving(false)
    }
  }

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || !reply.trim()) return
    setSaving(true)
    setError('')
    try {
      const res = await apiService.supportReply(selectedId, reply.trim())
      setDetail(res.data || null)
      setReply('')
      await load()
    } catch (err: any) {
      setError(err.message || 'Yanıt gönderilemedi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="h-full bg-[#f8fafb] p-6 dark:bg-slate-950">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LifeBuoy className="h-6 w-6 text-red-600" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-slate-100">
              {t('console.nav.support')}
            </h1>
            <p className="text-sm text-gray-500 dark:text-slate-400">
              support@dbstorages.com · SoMa, San Francisco
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500"
        >
          <Plus className="h-4 w-4" /> Yeni ticket
        </button>
      </div>

      {error ? (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-lg border bg-white dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <div className="flex items-center gap-2 p-4 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…
            </div>
          ) : !rows.length ? (
            <p className="p-4 text-sm text-slate-500">Henüz ticket yok.</p>
          ) : (
            <ul className="divide-y dark:divide-slate-800">
              {rows.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => openTicket(r.id)}
                    className={`w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      selectedId === r.id ? 'bg-red-50/60 dark:bg-red-950/20' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {r.subject}
                      </span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {r.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {r.category} · {r.priority} · {r.id}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          {!detail ? (
            <p className="text-sm text-slate-500">Bir ticket seçin veya oluşturun.</p>
          ) : (
            <>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {detail.ticket.subject}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {detail.ticket.status} · {detail.ticket.priority} ·{' '}
                {detail.ticket.id}
              </p>
              <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
                {(detail.messages || []).map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-md px-3 py-2 text-sm ${
                      m.author_type === 'staff'
                        ? 'bg-red-50 text-slate-800 dark:bg-red-950/30 dark:text-slate-100'
                        : 'bg-slate-50 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">
                      {m.author_type} · {m.author_name || '—'}
                    </div>
                    <div className="whitespace-pre-wrap">{m.body}</div>
                  </div>
                ))}
              </div>
              {detail.ticket.status !== 'closed' ? (
                <form onSubmit={sendReply} className="mt-4 flex gap-2">
                  <input
                    className="flex-1 rounded border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    placeholder="Yanıt yazın…"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={saving || !reply.trim()}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-2 text-sm text-white dark:bg-red-600"
                  >
                    <Send className="h-3.5 w-3.5" /> Gönder
                  </button>
                </form>
              ) : null}
            </>
          )}
        </div>
      </div>

      {showCreate ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={create}
            className="w-full max-w-md space-y-3 rounded-lg border bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <h3 className="text-base font-semibold">Yeni destek ticket’ı</h3>
            <input
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              placeholder="Konu"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              required
              minLength={3}
            />
            <select
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="general">general</option>
              <option value="billing">billing</option>
              <option value="technical">technical</option>
              <option value="cloud">cloud</option>
              <option value="account">account</option>
            </select>
            <textarea
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              rows={5}
              placeholder="Mesaj"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              required
              minLength={5}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded px-3 py-1.5 text-sm text-slate-600"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded bg-red-600 px-3 py-1.5 text-sm text-white"
              >
                {saving ? '…' : 'Oluştur'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}

export default SupportPage
