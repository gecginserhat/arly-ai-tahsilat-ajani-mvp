import { Construction } from 'lucide-react'
import { findNavItem } from '../../lib/nav'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { PageHeader } from './PageHeader'

/** Aşama 1 iskeleti: içeriği sonraki aşamalarda dolacak sayfalar için ortak görünüm */
export function PlaceholderPage({ path, title }: { path: string; title?: string }) {
  const item = findNavItem(path)
  const Icon = item?.icon ?? Construction
  return (
    <>
      <PageHeader title={title ?? item?.label ?? ''} description={item?.description} />
      <Card>
        <EmptyState
          icon={Icon}
          title="Bu ekran hazırlanıyor"
          description={item ? `İçerik ${item.stage}. aşamada eklenecek.` : undefined}
        />
      </Card>
    </>
  )
}
