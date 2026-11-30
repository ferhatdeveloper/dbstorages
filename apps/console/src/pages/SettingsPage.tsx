import React from 'react'
import { LocaleToggle, ThemeToggle, useLocale } from '@graphcore/shared'

const SettingsPage = () => {
  const { t } = useLocale()

  return (
    <div className="flex h-full flex-col items-center justify-center bg-[#f8fafb] dark:bg-slate-950">
      <div className="mx-auto max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t('studio.settings.title')}
        </h2>
        <p className="mb-6 text-slate-600 dark:text-slate-400">
          {t('common.language')} · {t('common.theme')}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
