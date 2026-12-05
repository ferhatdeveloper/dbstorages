import React, { useEffect, useState } from 'react'
import { Mail, MapPin } from 'lucide-react'
import { apiService, useLocale } from '@graphcore/shared'
import MarketingShell from '../components/MarketingShell'

const SUPPORT_EMAIL = 'support@dbstorages.com'
const MAP_EMBED =
  'https://www.openstreetmap.org/export/embed.html?bbox=-122.41%2C37.77%2C-122.39%2C37.79&layer=mapnik'
const MAP_LINK = 'https://www.openstreetmap.org/#map=15/37.778/-122.40'

const ContactPage: React.FC = () => {
  const { t } = useLocale()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('general')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [successId, setSuccessId] = useState('')
  const [contactEmail, setContactEmail] = useState(SUPPORT_EMAIL)
  const [locationLine, setLocationLine] = useState(
    'SoMa District, San Francisco, CA 94107, United States'
  )

  useEffect(() => {
    apiService
      .supportContact()
      .then((res) => {
        if (res.data?.email) setContactEmail(res.data.email)
        if (res.data?.location) setLocationLine(res.data.location)
      })
      .catch(() => {})
  }, [])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError('')
    setSuccessId('')
    try {
      const res = await apiService.supportCreateTicket({
        name,
        email,
        subject,
        category,
        message,
        source: 'web',
      })
      const id = res.data?.ticket?.id
      setSuccessId(id || 'ok')
      setSubject('')
      setMessage('')
    } catch (err: any) {
      setError(err.message || t('web.contact.error'))
    } finally {
      setSending(false)
    }
  }

  return (
    <MarketingShell active="contact">
      <main className="landing-main hz-section">
        <div className="hz-container" style={{ maxWidth: 1040 }}>
          <p className="hz-pill">{t('web.contact.pill')}</p>
          <h1 className="hz-h1" style={{ marginTop: 8 }}>
            {t('web.contact.title')}
          </h1>
          <p className="hz-lead" style={{ maxWidth: 560 }}>
            {t('web.contact.lead')}
          </p>

          <div
            className="hz-grid-2"
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 0.9fr)',
              gap: '2rem',
              marginTop: '2rem',
              alignItems: 'start',
            }}
          >
            <form
              onSubmit={onSubmit}
              className="hz-card"
              style={{
                padding: '1.25rem',
                display: 'grid',
                gap: '0.75rem',
              }}
            >
              <label className="grid gap-1 text-sm">
                {t('web.contact.name')}
                <input
                  className="hz-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t('web.contact.email')}
                <input
                  type="email"
                  className="hz-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t('web.contact.subject')}
                <input
                  className="hz-input"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                  minLength={3}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t('web.contact.category')}
                <select
                  className="hz-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="general">general</option>
                  <option value="billing">billing</option>
                  <option value="technical">technical</option>
                  <option value="cloud">cloud</option>
                  <option value="account">account</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                {t('web.contact.message')}
                <textarea
                  className="hz-input"
                  rows={6}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  minLength={5}
                />
              </label>
              {error ? (
                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              ) : null}
              {successId ? (
                <p className="text-sm text-emerald-700 dark:text-emerald-400">
                  {t('web.contact.success')}
                  {successId !== 'ok' ? ` (#${successId})` : ''}
                </p>
              ) : null}
              <button
                type="submit"
                className="hz-btn-solid"
                disabled={sending}
                style={{ justifySelf: 'start' }}
              >
                {sending ? t('web.contact.sending') : t('web.contact.submit')}
              </button>
            </form>

            <aside className="hz-card" style={{ padding: '1.25rem' }}>
              <h2 className="text-lg font-semibold" style={{ marginBottom: 12 }}>
                {t('web.contact.hq')}
              </h2>
              <p
                className="flex items-start gap-2 text-sm"
                style={{ marginBottom: 10 }}
              >
                <Mail className="h-4 w-4 shrink-0 mt-0.5" aria-hidden />
                <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
              </p>
              <p
                className="flex items-start gap-2 text-sm"
                style={{ marginBottom: 16 }}
              >
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" aria-hidden />
                <span>{locationLine}</span>
              </p>
              <p className="text-xs opacity-70" style={{ marginBottom: 8 }}>
                {t('web.contact.mapTitle')}
              </p>
              <div
                style={{
                  borderRadius: 12,
                  overflow: 'hidden',
                  border: '1px solid var(--lc-border, #e2e8f0)',
                  aspectRatio: '4 / 3',
                }}
              >
                <iframe
                  title={t('web.contact.mapTitle')}
                  src={MAP_EMBED}
                  style={{ width: '100%', height: '100%', border: 0 }}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
              <a
                href={MAP_LINK}
                target="_blank"
                rel="noreferrer"
                className="text-sm"
                style={{ display: 'inline-block', marginTop: 10 }}
              >
                {t('web.contact.openMap')} →
              </a>
            </aside>
          </div>
        </div>
      </main>
      <style>{`
        @media (max-width: 860px) {
          .hz-grid-2 { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </MarketingShell>
  )
}

export default ContactPage
