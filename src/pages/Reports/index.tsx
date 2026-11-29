import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { PieChart, Save, HardHat, Activity } from 'lucide-react';
import { FinanceReport } from './FinanceReport';
// DEMO: the project progress report (stages and work done per site).
import { ProgressReport } from './ProgressReport';
import { SavedReports } from './SavedReports';
import { LabourWeek } from './LabourWeek';
import { PageTitle, Tabs } from '../../ui';

export function Reports() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;

  return (
    <div className="space-y-4">
      <PageTitle title="Reports & Analytics" wide={currentPath.includes('/labour')} />
      <p className="text-sm text-muted">Financial summaries and project progress reports.</p>

      {/* Tab bar scrolls horizontally on a phone if the labels won't fit, so
          the active tab stays reachable without hiding the others behind an
          overflow menu. */}
      <Tabs
        fit
        label="Reports"
        value={currentPath.includes('/labour') ? '/reports/labour' : currentPath.includes('/saved') ? '/reports/saved' : currentPath.includes('/progress') ? '/reports/progress' : '/reports'}
        onChange={(to) => navigate(to)}
        options={[
          { value: '/reports', label: 'Financial Overview', short: 'Money', icon: PieChart },
          { value: '/reports/progress', label: 'Project Progress', short: 'Progress', icon: Activity },
          { value: '/reports/labour', label: 'Labour for the week', short: 'Labour', icon: HardHat },
          { value: '/reports/saved', label: 'Saved Reports', short: 'Saved', icon: Save },
        ]}
      />

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 min-h-[500px]">
        <Routes>
          <Route path="/" element={<FinanceReport />} />
          <Route path="/progress" element={<ProgressReport />} />
          <Route path="/labour" element={<LabourWeek />} />
          <Route path="/saved" element={<SavedReports />} />
        </Routes>
      </div>
    </div>
  );
}
