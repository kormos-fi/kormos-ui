import { Navigate, Route, Routes } from 'react-router-dom'

import { Header } from './components/Header'
import { ModalRenderer } from './components/Modals'
import { EarnPage, LockPage, PortfolioPage } from './pages'

const App = () => {
  return (
    <div className="min-h-dvh text-slate-700">
      <Header />
      <main className="pt-10 pb-10 md:pt-18">
        <Routes>
          <Route path="/" element={<Navigate to="/earn" replace />} />
          <Route path="/earn" element={<EarnPage />} />
          <Route path="/lock" element={<LockPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
        </Routes>
      </main>
      <ModalRenderer />
    </div>
  )
}

export default App
