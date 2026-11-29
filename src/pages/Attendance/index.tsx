import { Routes, Route } from 'react-router-dom';
import { AttendanceDashboard } from './AttendanceDashboard';
import { WageCalculator } from './WageCalculator';
import { NoSiteDays } from './NoSiteDays';

export function Attendance() {
  return (
    <Routes>
      <Route path="/" element={<AttendanceDashboard />} />
      <Route path="/wages" element={<WageCalculator />} />
      <Route path="/no-site" element={<NoSiteDays />} />
    </Routes>
  );
}
