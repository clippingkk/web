'use client'
import Button from '@annatarhe/lake-ui/button'
import InputField from '@annatarhe/lake-ui/form-input-field'
import Modal from '@annatarhe/lake-ui/modal'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import { z } from 'zod/v4'

import { LibraryIcon } from '@/components/icons'
import { ExportDataToDocument } from '@/gql/graphql'
import { useTranslation } from '@/i18n/client'
import { ExportDestination } from '@/schema/generated'
import { graphqlRequest } from '@/services/graphql-client'

import ExportTriggerButton from './export-trigger-button'

function ExportToObsidian({ email }: { email: string }) {
  const [visible, setVisible] = useState(false)
  const open = () => setVisible(true)
  const close = () => setVisible(false)
  const { t } = useTranslation(undefined, 'settings')

  const formSchema = z.object({
    endpoint: z.string().email(t('exports.errors.invalidEmail')).max(255),
  })

  type FormValues = z.infer<typeof formSchema>

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      endpoint: email,
    },
  })

  const onSubmit = async (data: FormValues) => {
    try {
      await graphqlRequest(
        ExportDataToDocument,
        { destination: ExportDestination.Obsidian, args: data.endpoint },
        { quiet: true }
      )
      toast.success(t('exports.queued'))
      reset()
      close()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('exports.failed'))
    }
  }
  return (
    <>
      <ExportTriggerButton
        onClick={open}
        icon={<LibraryIcon className="text-lake-accent-text" />}
        title={t('exports.obsidian')}
        description={t('exports.obsidianDescription')}
      />
      <Modal
        isOpen={visible}
        onClose={close}
        title={t('exports.obsidianTitle')}
      >
        <form className="w-full p-4" onSubmit={handleSubmit(onSubmit)}>
          <p className="text-lake-fg-muted mb-4">{t('exports.obsidianTips')}</p>

          <div className="mb-4">
            <Controller
              name="endpoint"
              control={control}
              render={({ field }) => (
                <InputField
                  {...field}
                  type="email"
                  label={t('exports.mailLabel')}
                  placeholder={t('exports.mailPlaceholder')}
                  error={errors.endpoint?.message}
                />
              )}
            />
          </div>

          <div className="mt-4 flex w-full justify-end">
            <Button type="submit" fullWidth loading={isSubmitting}>
              {t('exports.obsidianSubmit')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}

export default ExportToObsidian
