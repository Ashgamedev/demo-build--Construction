import { useState, useEffect } from 'react';
import { PageTitle, BarAction } from '../../ui';
import { useCustomerStore } from '../../store/customerStore';
import { useAuthStore } from '../../store/authStore';
import { Plus, Search, MapPin, Phone, Mail, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CustomerModal } from './CustomerModal';
import { Customer } from '../../types';

export function CustomerList() {
  const { customers, loading, subscribe } = useCustomerStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  useEffect(() => {
    const unsub = subscribe();
    return () => unsub();
  }, [subscribe]);

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.phone || '').includes(searchTerm)
  );

  if (loading) return <div>Loading customers…</div>;

  return (
    <div className="space-y-6">
      <PageTitle title="Customers" actions={<BarAction icon={Plus} label="New Customer" onClick={() => setShowCreate(true)} />} />

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="p-4 border-b border-gray-200">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search customers…"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 w-full border border-gray-300 rounded-md focus:ring-navy-500 focus:border-navy-500"
            />
          </div>
        </div>

        {/* PHONE: one card per customer; tap it to open his page. */}
        <ul className="sm:hidden divide-y divide-gray-100" data-testid="customer-cards">
          {filteredCustomers.map(customer => (
            <li key={'c-' + customer.id} className="flex items-start gap-3 px-3.5 py-3">
              <Link to={`/customers/${customer.id}`} className="min-w-0 flex-1">
                <div className="font-semibold text-gray-900">{customer.name}</div>
                <div className="text-sm text-gray-600 flex items-center gap-1.5 mt-0.5"><Phone className="w-3.5 h-3.5 shrink-0" /> {customer.phone}</div>
                {customer.billingAddress && <div className="text-sm text-gray-500 truncate">{customer.billingAddress}</div>}
              </Link>
              {isAdmin && (
                <button onClick={() => setEditing(customer)} className="shrink-0 p-2 text-gray-500 hover:text-navy-700" aria-label={'Edit ' + customer.name}>
                  <Pencil className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
          {filteredCustomers.length === 0 && <li className="p-8 text-center text-gray-500">No customers found.</li>}
        </ul>
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 text-sm">
                <th className="p-4 font-medium">Name</th>
                <th className="p-4 font-medium">Contact</th>
                <th className="p-4 font-medium">Billing Address</th>
                <th className="p-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.map(customer => (
                <tr key={customer.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="p-4 font-medium text-gray-900">{customer.name}</td>
                  <td className="p-4 text-gray-600 text-sm">
                    <div className="flex items-center"><Phone className="w-3 h-3 mr-2" /> {customer.phone}</div>
                    {customer.email && <div className="flex items-center mt-1"><Mail className="w-3 h-3 mr-2" /> {customer.email}</div>}
                  </td>
                  <td className="p-4 text-gray-600 text-sm">
                    <div className="flex items-start"><MapPin className="w-4 h-4 mr-2 flex-shrink-0 text-gray-400" /> {customer.billingAddress}</div>
                  </td>
                  <td className="p-4 text-right whitespace-nowrap">
                    {isAdmin && (
                      <button
                        onClick={() => setEditing(customer)}
                        className="text-gray-500 hover:text-navy-700 text-sm font-medium mr-4 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                    )}
                    <Link to={`/customers/${customer.id}`} className="text-navy-600 hover:text-navy-800 text-sm font-medium">View Profile</Link>
                  </td>
                </tr>
              ))}
              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-gray-500">No customers found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && <CustomerModal onClose={() => setShowCreate(false)} />}
      {editing && <CustomerModal customerToEdit={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
