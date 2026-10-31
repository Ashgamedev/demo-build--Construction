import { Routes, Route } from 'react-router-dom';
import { QuotationBuilder } from './Builder';
import { QuotationHome, CustomerQuotations, ProjectQuotations, TypeQuotations } from './QuotationTree';

/**
 * Quotations are organised customer > project > type > versions (22 Oct 2026).
 * The old single page listed every quotation for every customer together.
 */
export function Quotations() {
  return (
    <Routes>
      <Route path="/" element={<QuotationHome />} />
      <Route path="/customer/:customerId" element={<CustomerQuotations />} />
      <Route path="/customer/:customerId/project/:projectId" element={<ProjectQuotations />} />
      <Route path="/customer/:customerId/project/:projectId/type/:type" element={<TypeQuotations />} />
      <Route path="/new" element={<QuotationBuilder />} />
      <Route path="/:id/edit" element={<QuotationBuilder />} />
    </Routes>
  );
}
