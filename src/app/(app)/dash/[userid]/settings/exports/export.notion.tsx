'use client'
import Button from '@annatarhe/lake-ui/button'
import InputField from '@annatarhe/lake-ui/form-input-field'
import Modal from '@annatarhe/lake-ui/modal'
import { zodResolver } from '@hookform/resolvers/zod'
import Image from 'next/image'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import { z } from 'zod/v4'

import BrandNotionLogo from '@/assets/brand-notion.svg'
import { ExportDataToDocument } from '@/gql/graphql'
import { useTranslation } from '@/i18n/client'
import { ExportDestination } from '@/schema/generated'
import { graphqlRequest } from '@/services/graphql-client'

import ExportTriggerButton from './export-trigger-button'

function ExportToNotion() {
  const [visible, setVisible] = useState(false)
  const { t } = useTranslation(undefined, 'settings')

  const formSchema = z.object({
    notionToken: z
      .string()
      .min(5, t('exports.errors.tokenTooShort'))
      .max(255, t('exports.errors.tokenTooLong')),
    notionPageId: z
      .string()
      .min(5, t('exports.errors.pageIdTooShort'))
      .max(255, t('exports.errors.pageIdTooLong')),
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
      notionToken: '',
      notionPageId: '',
    },
  })

  const onSubmit = async (data: FormValues) => {
    try {
      await graphqlRequest(
        ExportDataToDocument,
        {
          destination: ExportDestination.Notion,
          args: `${data.notionToken}|${data.notionPageId}`,
        },
        { quiet: true }
      )
      toast.success(t('exports.queued'))
      reset()
      setVisible(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('exports.failed'))
    }
  }
  return (
    <>
      <ExportTriggerButton
        onClick={() => setVisible(true)}
        icon={
          <Image
            src={BrandNotionLogo}
            width={BrandNotionLogo.width / 1.5}
            height={BrandNotionLogo.height / 1.5}
            alt="notion"
          />
        }
        title={t('exports.notion')}
        description={t('exports.notionDescription')}
      />
      <Modal
        title={t('exports.notionTitle')}
        isOpen={visible}
        onClose={() => setVisible(false)}
      >
        <div className="w-full p-4">
          <iframe
            title="guide"
            src="//player.bilibili.com/player.html?aid=503430935&bvid=BV1Tg411G7gG&cid=349347987&page=1"
            sandbox="allow-scripts allow-popups"
            scrolling="no"
            allow="fullscreen"
            className="m-auto hidden max-h-96 w-144 border-0 lg:block"
            height="768px"
            width="1024px"
          />
          <form
            className="flex w-full flex-col items-center justify-center"
            onSubmit={handleSubmit(onSubmit)}
          >
            <Controller
              name="notionToken"
              control={control}
              render={({ field }) => (
                <InputField
                  {...field}
                  label={t('exports.notionTokenLabel')}
                  className="flex w-full items-center"
                  placeholder={t('exports.notionTokenLabel')}
                  error={errors.notionToken?.message}
                />
              )}
            />
            <Controller
              name="notionPageId"
              control={control}
              render={({ field }) => (
                <InputField
                  {...field}
                  label={t('exports.notionTargetLabel')}
                  className="mt-4 flex w-full items-center"
                  placeholder={t('exports.notionTargetPlaceholder')}
                  error={errors.notionPageId?.message}
                />
              )}
            />
            <div className="mt-4 w-full text-right">
              <Button type="submit" loading={isSubmitting}>
                {t('exports.notionSubmit')}
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </>
  )
}

export default ExportToNotion
