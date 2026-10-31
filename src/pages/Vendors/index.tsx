import { Route, Routes } from 'react-router-dom';
import { VendorList } from './VendorList';
import { VendorDetail } from './VendorDetail';

/**
 * Shops & suppliers. The list, and one page per shop.
 *
 * Until 30 Sep 2026 this was a single flat list nobody could click, so a shop's
 * own account — what it billed, what was paid, what is still open — existed
 * nowhere in the system.
 */
export function Vendors() {
  return (
    <Routes>
      <Route index element={<VendorList />} />
      <Route path=":id" element={<VendorDetail />} />
    </Routes>
  );
}
