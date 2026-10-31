import { useState } from 'react';
import { useVendorStore } from '../../store/vendorStore';
import { Vendor } from '../../types';

interface Props {
  vendorToEdit?: Vendor | null;
  onClose: () => void;
}

/**
 * Add or correct a shop / supplier. The credit period especially matters — it
 * drives the due dates on the Saturday screen — so it has to be fixable.
 */
export function VendorModal({ vendorToEdit, onClose }: Props) {
  const { addVendor, updateVendor } = useVendorStore();
  const isEdit = !!vendorToEdit;

  const [name, setName] = useState(vendorToEdit?.name || '');
  const [phone, setPhone] = useState(vendorToEdit?.phone || '');
  const [category, setCategory] = useState(vendorToEdit?.category || '');
  const [creditDays, setCreditDays] = useState<number | ''>(vendorToEdit?.defaultCreditDays ?? '');
  const [address, setAddress] = useState(vendorToEdit?.address || '');
  const [gstNumber, setGstNumber] = useState(vendorToEdit?.gstNumber || '');
  const [notes, setNotes] = useState(vendorToEdit?.notes || '');
  const [isActive, setIsActive] = useState(vendorToEdit?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert('Enter the shop / supplier name');
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || undefined,
        category: category.trim() || undefined,
        defaultCreditDays: creditDays === '' ? undefined : Number(creditDays),
        address: address.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        isActive,
      };
      if (isEdit && vendorToEdit) {
        await updateVendor(vendorToEdit.id, payload);
      } else {
        await addVendor(payload as any);
      }
      onClose();
    } catch (error: any) {
      setSaveError(`Could not save this shop: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const field = 'mt-1 block w-full border border-gray-300 rounded p-2 text-sm';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">{isEdit ? 'Edit Shop / Supplier' : 'Add Shop / Supplier'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {saveError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-md border border-red-200 break-words" role="alert">{saveError}</div>
          )}
          <div>
            <label className="block text-sm font-medium">Name</label>
            <input type="text" required value={name} onChange={e => setName(e.target.value)} className={field} placeholder="e.g. SRK Cements" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Phone</label>
              <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className={field} />
            </div>
            <div>
              <label className="block text-sm font-medium">What they supply</label>
              <input type="text" value={category} onChange={e => setCategory(e.target.value)} className={field} placeholder="Cement & steel" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium">Credit period (days)</label>
            <input type="number" min="0" value={creditDays} onChange={e => setCreditDays(e.target.value === '' ? '' : Number(e.target.value))} className={field} placeholder="0 = cash / pay immediately" />
            <p className="text-xs text-gray-500 mt-1">Used to work out when a bill from this shop falls due on the Saturday screen.</p>
          </div>
          <div>
            <label className="block text-sm font-medium">Address (optional)</label>
            <input type="text" value={address} onChange={e => setAddress(e.target.value)} className={field} />
          </div>
          <div>
            <label className="block text-sm font-medium">GST number (optional)</label>
            <input type="text" value={gstNumber} onChange={e => setGstNumber(e.target.value)} className={field} />
          </div>
          <div>
            <label className="block text-sm font-medium">Notes (optional)</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} className={field} rows={2} />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="rounded border-gray-300" />
            Active (uncheck to hide a shop you no longer use)
          </label>

          <div className="flex justify-end space-x-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50">
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Shop'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
