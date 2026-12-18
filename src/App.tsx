import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import DashboardPage from './pages/DashboardPage'
import NotFoundPage from './pages/NotFoundPage'

// Ekranlar ihtiyaç anında yüklenir; ilk açılış hızlı olur
const ApprovalQueuePage = lazy(() => import('./pages/ApprovalQueuePage'))
const AuditLogPage = lazy(() => import('./pages/AuditLogPage'))
const BankReconciliationPage = lazy(() => import('./pages/BankReconciliationPage'))
const CallListPage = lazy(() => import('./pages/CallListPage'))
const ChequesPage = lazy(() => import('./pages/ChequesPage'))
const CustomerDetailPage = lazy(() => import('./pages/CustomerDetailPage'))
const CustomersPage = lazy(() => import('./pages/CustomersPage'))
const DisputesPage = lazy(() => import('./pages/DisputesPage'))
const DunningFlowsPage = lazy(() => import('./pages/DunningFlowsPage'))
const ImportPage = lazy(() => import('./pages/ImportPage'))
const InvoicesPage = lazy(() => import('./pages/InvoicesPage'))
const PromisesPage = lazy(() => import('./pages/PromisesPage'))
const RepliesPage = lazy(() => import('./pages/RepliesPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const TeamPage = lazy(() => import('./pages/TeamPage'))

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="onay-kuyrugu" element={<ApprovalQueuePage />} />
        <Route path="arama-listesi" element={<CallListPage />} />
        <Route path="gelen-cevaplar" element={<RepliesPage />} />
        <Route path="odeme-sozleri" element={<PromisesPage />} />
        <Route path="itirazlar" element={<DisputesPage />} />
        <Route path="banka-mutabakati" element={<BankReconciliationPage />} />
        <Route path="cek-senet" element={<ChequesPage />} />
        <Route path="musteriler" element={<CustomersPage />} />
        <Route path="musteriler/:id" element={<CustomerDetailPage />} />
        <Route path="faturalar" element={<InvoicesPage />} />
        <Route path="ice-aktarma" element={<ImportPage />} />
        <Route path="hatirlatma-akislari" element={<DunningFlowsPage />} />
        <Route path="raporlar" element={<ReportsPage />} />
        <Route path="ekip" element={<TeamPage />} />
        <Route path="ayarlar" element={<SettingsPage />} />
        <Route path="denetim-kaydi" element={<AuditLogPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
