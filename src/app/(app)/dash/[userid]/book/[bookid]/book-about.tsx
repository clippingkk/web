import BookSummary from '@/components/book/book-summary'
import { LibraryIcon } from '@/components/icons'
import { getTranslation } from '@/i18n'
import type { WenquBook } from '@/services/wenqu'

type BookAboutProps = {
  book: WenquBook | null
}

function paragraphs(text: string) {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
}

/** What Douban knows about the book: its summary, its author and its facts. */
async function BookAbout({ book }: BookAboutProps) {
  const { t } = await getTranslation(undefined, 'library')
  if (!book) {
    return (
      <p className="text-lake-fg-muted flex items-center gap-2 py-6">
        <LibraryIcon className="size-4" aria-hidden="true" />
        {t('book.details.empty')}
      </p>
    )
  }
  const facts = [
    [t('book.details.originTitle'), book.originTitle],
    [t('book.details.authorName'), book.author],
    [t('book.details.publisher'), book.press],
    [t('book.details.published'), book.pubdate?.slice(0, 10)],
    [t('book.details.pages'), book.totalPages ? String(book.totalPages) : ''],
    [t('book.details.isbn'), book.isbn],
  ].filter(([, value]) => value && String(value).trim())

  return (
    <div className="flex max-w-3xl flex-col gap-8 pt-2">
      {book.summary ? (
        <section className="flex flex-col gap-2">
          <BookSummary
            summary={book.summary}
            title={t('book.details.summary')}
            showMoreLabel={t('book.showMore')}
            showLessLabel={t('book.showLess')}
          />
        </section>
      ) : null}
      {book.authorIntro ? (
        <section className="flex flex-col gap-2">
          <h2 className="type-eyebrow">{t('book.details.author')}</h2>
          <div className="text-lake-fg flex flex-col gap-2 text-[0.9375rem] leading-relaxed">
            {paragraphs(book.authorIntro).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </section>
      ) : null}
      {facts.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="type-eyebrow">{t('book.details.facts')}</h2>
          <dl className="rounded-lake-panel border-lake-line bg-lake-surface-raised @page-sm:grid-cols-2 grid gap-x-6 gap-y-3 border px-4 py-3.5">
            {facts.map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="text-lake-fg-subtle text-xs">{key}</dt>
                <dd className="text-lake-fg mt-0.5 truncate" title={value}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  )
}

export default BookAbout
