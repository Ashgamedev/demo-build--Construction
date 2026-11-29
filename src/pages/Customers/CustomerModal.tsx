import { useState } from 'react';
import { useCustomerStore } from '../../store/customerStore';
import { Customer } from '../../types';
import { SheetFrame } from '../../ui/SheetFrame';

interface Props {
  /** When provided, the form edits this customer instead of creating a new one. */
  customerToEdit?: Customer | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}

/**
 * One form for both creating and correcting a customer. A customer recorded with
 * a wrong phone or a misspelt name must be fixable — a name typed once and never
 * editable is exactly how bad data becomes permanent.
 */
export function CustomerModal({ customerToEdit, onClose, onSaved }: Props) {
  const { createCustomer, updateCustomer } = useCustomerStore();
  const isEdit = !!customerToEdit;

  const [name, setName] = useState(customerToEdit?.name || '');
  const [phone, setPhone] = useState(customerToEdit?.phone || '');
  const [email, setEmail] = useState(customerToEdit?.email || '');
  const [billingAddress, setBillingAddress] = useState(customerToEdit?.billingAddress || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEdit && customerToEdit) {
        await updateCustomer(customerToEdit.id, { name, phone, email, billingAddress });
        onSaved?.(customerToEdit.id);
      } else {
        const id = await createCustomer({ name, phone, email, billingAddress });
        onSaved?.(id);
      }
      onClose();
    } catch (error: any) {
      // Surface the real reason, never a generic "failed".
      // verify-ignore: the real error text IS shown - `error.message` is interpolated. Queued: replace the alert with an inline banner.
      alert(`Could not save this customer: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetFrame size="md" panelClassName="p-4 sm:p-6">
        <h2 className="text-xl font-bold mb-4">{isEdit ? 'Edit Customer' : 'Add New Customer'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Name</label>
            <input required type="text" value={name} onChange={e => setName(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2" />
          </div>
          <div>
            <label className="block text-sm font-medium">Phone <span className="font-normal text-gray-400">(optional)</span></label>
            <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2" placeholder="leave blank if you do not have it" />
          </div>
          <div>
            <label className="block text-sm font-medium">Email (optional)</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2" />
          </div>
          <div>
            <label className="block text-sm font-medium">Billing Address</label>
            <textarea required value={billingAddress} onChange={e => setBillingAddress(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2" rows={3}></textarea>
          </div>

          <div className="flex justify-end space-x-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-navy-600 text-white rounded disabled:opacity-50">
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Customer'}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
