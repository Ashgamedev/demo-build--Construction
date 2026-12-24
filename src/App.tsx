import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
// DEMO: sales-side modules the builder clients on the Alpha line do not have.
import { Leads } from './pages/Leads';
import { Quotations } from './pages/Quotations';
import { Agreements } from './pages/Agreements';
import { CaseStudies } from './pages/CaseStudies';
import CustomerBills from './pages/CustomerBills';
import { SharedProjectStagesView } from './pages/SharedProjectStagesView';
import { Projects } from './pages/Projects';
import { Finance } from './pages/Finance';
import { Dashboard } from './pages/Dashboard';
import { Home } from './pages/Home';
import { UiGallery } from './pages/UiGallery';
import { Customers } from './pages/Customers';
import { Workforce } from './pages/Workforce';
import { Settings } from './pages/Settings';
import { Reports } from './pages/Reports';
import { Attendance } from './pages/Attendance';
import { Purchases } from './pages/Purchases';
import { Vendors } from './pages/Vendors';
import { Products } from './pages/Products';
import { MaterialHistory } from './pages/Projects/MaterialHistory';
import { Settlements } from './pages/Settlements';
import { PayBacks } from './pages/PayBacks';
import { SettlementList } from './pages/Settlements/SettlementList';
import { SupervisorView } from './pages/SupervisorView';
import { ErrorBoundary } from './components/ErrorBoundary';

function App() {
  return (
    // Last resort: catches failures outside the page area - including in the
    // sidebar, header, or routing itself - so a crash never leaves a blank
    // screen with no way back.
    <ErrorBoundary variant="app">
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/supervisor" element={<SupervisorView />} />
        {/* The customer's read-only progress link (DEMO). */}
        <Route path="/shared/project/:projectId/stages" element={<SharedProjectStagesView />} />

        <Route element={<Layout />}>
          {/* Home is the first page (REDESIGN-PLAN.md decision 3); today's dashboard is
              unchanged at /overview, one of Home's icons. */}
          <Route path="/" element={<Home />} />
          <Route path="/overview" element={<Dashboard />} />
          {/* Every screen part, made-up content - not in any menu. */}
          <Route path="/ui" element={<UiGallery />} />
          <Route path="/customers/*" element={<Customers />} />
          <Route path="/leads/*" element={<Leads />} />
          <Route path="/quotations/*" element={<Quotations />} />
          <Route path="/agreements/*" element={<Agreements />} />
          <Route path="/case-studies" element={<CaseStudies />} />
          {/* "Projects" is the internal route; the product calls them Sites. */}
          <Route path="/projects/*" element={<Projects />} />
          <Route path="/settlements" element={<Settlements />} />
          <Route path="/pay-backs" element={<PayBacks />} />
          <Route path="/settlements/:group" element={<SettlementList />} />
          <Route path="/workforce/*" element={<Workforce />} />
          <Route path="/attendance/*" element={<Attendance />} />
          <Route path="/purchases/*" element={<Purchases />} />
          <Route path="/vendors/*" element={<Vendors />} />
          <Route path="/products" element={<Products />} />
          {/* Every count and move at the company store - the full list. */}
          <Route path="/products/store" element={<MaterialHistory store />} />
          <Route path="/finance/*" element={<Finance />} />
          <Route path="/customer-bills/*" element={<CustomerBills />} />
          <Route path="/reports/*" element={<Reports />} />
          <Route path="/settings/*" element={<Settings />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
