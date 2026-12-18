import { SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'

export default function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={SearchX}
        title="Sayfa bulunamadı"
        description="Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir."
        action={
          <Link to="/" className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-medium text-white hover:bg-brand-900">
            Genel bakışa dön
          </Link>
        }
      />
    </Card>
  )
}
