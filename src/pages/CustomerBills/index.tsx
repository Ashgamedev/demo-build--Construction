import { Route, Routes } from 'react-router-dom';
import { BillForm } from './BillForm';
import { BillList } from './BillList';
import { BillPage } from './BillPage';

/** Bills to the customer (BILLING-PLAN.md). Bills FROM shops are under /purchases. */
export default function CustomerBills() {
  return (
    <Routes>
      <Route index element={<BillList />} />
      <Route path="new" element={<BillForm />} />
      <Route path=":id" element={<BillPage />} />
      <Route path=":id/change" element={<BillForm />} />
    </Routes>
  );
}
