'use client'

import Button from '@annatarhe/lake-ui/button'
import { useState } from 'react'

import { ShareIcon } from '@/components/icons'
import BookSharePreview from '@/components/preview/preview-book'
import type { WenquBook } from '@/services/wenqu'

type BookShareButtonProps = {
  book: WenquBook
  /** Owner of the shelf; the poster's QR code links to their book page. */
  uid: number
  /** Sizes the random sample of highlights shown on the poster. */
  clippingsCount: number
  label: string
  variant?: 'primary' | 'secondary'
}

function BookShareButton({
  book,
  uid,
  clippingsCount,
  label,
  variant = 'primary',
}: BookShareButtonProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant={variant}
        size="sm"
        leadingIcon={<ShareIcon className="size-4" />}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <BookSharePreview
        opened={open}
        onCancel={() => setOpen(false)}
        book={book}
        uid={uid}
        clippingsCount={clippingsCount}
      />
    </>
  )
}

export default BookShareButton
