'use client'

import Button from '@annatarhe/lake-ui/button'
import Modal from '@annatarhe/lake-ui/modal'
import Spinner from '@annatarhe/lake-ui/spinner'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { AskIcon } from '@/components/icons'
import Markdown from '@/components/markdown/markdown'
import { FetchUserPersonalityDocument } from '@/gql/graphql'
import { useTranslation } from '@/i18n/client'
import { graphqlRequest } from '@/services/graphql-client'

type PersonalityViewProps = {
  uid: number
}

/** Premium: an AI portrait of the owner's reading, from their highlights. */
function PersonalityView({ uid }: PersonalityViewProps) {
  const { t } = useTranslation(undefined, 'profile')
  const [open, setOpen] = useState(false)
  const { data, isFetching, error } = useQuery({
    queryKey: ['graphql', 'FetchUserPersonality', uid],
    queryFn: ({ signal }) =>
      graphqlRequest(FetchUserPersonalityDocument, { id: uid }, { signal }),
    enabled: open,
    // a portrait costs AI credits: keep it for the visit, never refetch it
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  })
  const text = data?.me.personalityByAI

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        leadingIcon={<AskIcon className="size-4" />}
        onClick={() => setOpen(true)}
      >
        {t('personality.open')}
      </Button>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={t('personality.title')}
        size="lg"
      >
        <div aria-live="polite" className="min-h-40">
          {isFetching ? (
            <div className="flex flex-col items-center gap-3 py-12">
              <Spinner size="md" />
              <p className="type-meta">{t('personality.loading')}</p>
            </div>
          ) : error ? (
            <p className="text-lake-danger text-sm">
              {error.message || t('personality.failed')}
            </p>
          ) : text ? (
            <Markdown
              className="text-lake-fg text-[0.9375rem] leading-relaxed"
              text={text}
            />
          ) : null}
        </div>
      </Modal>
    </>
  )
}

export default PersonalityView
