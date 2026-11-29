import { Routes, Route } from 'react-router-dom';
import { ProjectList } from './ProjectList';
import { ProjectDetails } from './ProjectDetails';
import { ContractorDashboard } from './ContractorDashboard';
import { MaterialHistory } from './MaterialHistory';
import { SiteLabourPerson } from './SiteLabourPerson';
import { SiteOtherCosts } from './SiteOtherCosts';
import { SiteMoneyIn } from './SiteMoneyIn';
import { SiteMoneyOut } from './SiteMoneyOut';
import { SiteBills } from './SiteBills';

export function Projects() {
  return (
    <Routes>
      <Route path="/" element={<ProjectList />} />
      <Route path="/:id" element={<ProjectDetails />} />
      <Route path="/:id/materials" element={<MaterialHistory />} />
      <Route path="/:projectId/labour/:workforceId" element={<SiteLabourPerson />} />
      {/* The full lists behind a site's Money tab - each a page of its own (18 Nov 2026). */}
      <Route path="/:id/other-costs" element={<SiteOtherCosts />} />
      <Route path="/:id/money-in" element={<SiteMoneyIn />} />
      <Route path="/:id/money-out" element={<SiteMoneyOut />} />
      <Route path="/:id/bills" element={<SiteBills />} />
      <Route path="/:projectId/contractors/:assignmentId" element={<ContractorDashboard />} />
    </Routes>
  );
}
